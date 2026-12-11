import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEventDto } from './dto/create-event.dto'; 
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { UpdateEventDto } from './dto/update-event.dto';
import { Prisma } from '@prisma/client';
import { EventPageQueryDto } from './dto/event-page-query.dto';
import { getEventStatus } from './event-status';

const EVENTS_PER_PAGE = 20;

@Injectable()
export class EventsService {
  constructor(private prisma: PrismaService) {}

  private readonly eventDetailsInclude = {
    creator: { select: { id: true, name: true, role: true, avatarUrl: true } },
    category: true,
    images: true,
    steps: { orderBy: { stepOrder: 'asc' as const } },
    _count: { select: { likes: true, comments: true, bookmarks: true, ratings: true } },
    amenities: {
      include: {
        amenity: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    },
  };

 async findAll() {
    return this.prisma.event.findMany({
      include: this.eventDetailsInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findPage(query: EventPageQueryDto) {
    // Treat SQL LIKE wildcards as literal search characters.
    const search = query.search?.trim().replace(/[\\%_]/g, '\\$&');
    const textFilter = search ? { contains: search, mode: Prisma.QueryMode.insensitive } : undefined;
    const where: Prisma.EventWhereInput = {
      categoryId: query.categoryId?.trim() || undefined,
      OR: textFilter ? [{ title: textFilter }, { description: textFilter }] : undefined,
    };

    return this.prisma.$transaction(async (transaction) => {
      const total = await transaction.event.count({ where });
      const totalPages = Math.ceil(total / EVENTS_PER_PAGE);
      const page = Math.min(query.page, Math.max(1, totalPages));
      const items = await transaction.event.findMany({
        where,
        include: this.eventDetailsInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * EVENTS_PER_PAGE,
        take: EVENTS_PER_PAGE,
      });

      return { items, total, totalPages, page, limit: EVENTS_PER_PAGE };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }
// find single event by id
  async findOne(id: string) {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: {
        ...this.eventDetailsInclude,
        amenities: { include: { amenity: { select: { id: true, name: true } } } },
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return event;
  }
  async findByCreator(creatorId: string) {
    return this.prisma.event.findMany({
      where: { creatorId },
      include: this.eventDetailsInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findTickets(userId: string) {
    const now = new Date();
    const tickets = await this.prisma.eventTicket.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        code: true,
        checkedInAt: true,
        event: {
          select: {
            id: true, title: true, location: true,
            startDate: true, endDate: true, duration: true,
          },
        },
      },
    });
    return tickets.map(ticket => ({ ...ticket, status: getEventStatus(ticket.event, now) }));
  }

  findTicket(eventId: string, userId: string) {
    return this.prisma.eventTicket.findUnique({
      where: { userId_eventId: { userId, eventId } },
      select: { code: true, checkedInAt: true },
    });
  }

  async reserveTicket(eventId: string, userId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const where = { userId_eventId: { userId, eventId } };
      const select = { code: true, checkedInAt: true };
      const existing = await transaction.eventTicket.findUnique({ where, select });
      if (existing) return existing;

      const event = await transaction.event.findUnique({ where: { id: eventId } });
      if (!event) throw new NotFoundException('Event not found.');
      if (event.isPaid) throw new BadRequestException('Paid ticket checkout is unavailable.');
      const status = getEventStatus(event, new Date());
      if (status === 'undated' || status === 'past') {
        throw new BadRequestException('Registration is closed for this event.');
      }

      await transaction.eventTicket.createMany({
        data: { userId, eventId },
        skipDuplicates: true,
      });
      return transaction.eventTicket.findUniqueOrThrow({ where, select });
    });
  }

  async checkIn(eventId: string, code: string, ownerId: string) {
    const now = new Date();
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found.');
    if (event.creatorId !== ownerId) throw new ForbiddenException('Only the event organizer can check in tickets.');
    if (getEventStatus(event, now) !== 'ongoing') {
      throw new BadRequestException('Check-in is open while the event is ongoing.');
    }

    const { count } = await this.prisma.eventTicket.updateMany({
      where: { code, eventId, checkedInAt: null, event: { creatorId: ownerId } },
      data: { checkedInAt: now },
    });
    const ticket = await this.prisma.eventTicket.findFirst({
      where: { code, eventId, event: { creatorId: ownerId } },
      select: { checkedInAt: true, user: { select: { name: true } } },
    });
    if (!ticket) throw new NotFoundException('No ticket with that code was found for this event.');
    return { ...ticket, alreadyCheckedIn: count === 0 };
  }
async create(userId: string, dto: CreateEventDto) {
  const user = await this.prisma.user.findUnique({
    where: { id: userId },
  });
 
  if (!user) {
    throw new Error('User does not exist');
  }
  return this.prisma.event.create({
    data: {
      title: dto.title,
      description: dto.description,
      duration: dto.duration,
      location: dto.location,
      isPaid: dto.isPaid,
      price: dto.price,
      categoryId: dto.categoryId,
      creatorId: userId,
      startDate: new Date(dto.startDate),
      endDate: dto.endDate ? new Date(dto.endDate) : undefined,
    },
    include: this.eventDetailsInclude,
  });
}


async update(eventId: string, userId: string, dto: UpdateEventDto, role?: string) {
  const event = await this.prisma.event.findUnique({
    where: { id: eventId },
  });

  if (!event) {
    throw new NotFoundException('Event not found');
  }

  // 🔐 Ownership check
  if (event.creatorId !== userId && role !== 'ADMIN') {
    throw new ForbiddenException('You are not allowed to edit this event');
  }

  const { amenityIds, ...fields } = dto;
  const startDate = dto.startDate == null ? dto.startDate : new Date(dto.startDate);
  const endDate = dto.endDate == null ? dto.endDate : new Date(dto.endDate);
  let duration = dto.duration;

  if (startDate !== undefined || endDate !== undefined) {
    const start = startDate === undefined ? event.startDate : startDate;
    const end = endDate === undefined ? event.endDate : endDate;
    if (end && (!start || end <= start)) {
      throw new BadRequestException('The end time must be after the start time.');
    }
    if (start && end) {
      duration = Math.ceil((end.getTime() - start.getTime()) / 60_000);
    }
  }

  return this.prisma.event.update({
    where: { id: eventId },
    data: {
      ...fields,
      duration,
      amenities: amenityIds && { deleteMany: {}, create: amenityIds.map(amenityId => ({ amenityId })) },
      startDate,
      endDate,
    },
    include: this.eventDetailsInclude,
  });
}

async remove(eventId: string, userId: string, role?: string) {
  const event = await this.prisma.event.findUnique({
    where: { id: eventId },
  });

  if (!event) {
    throw new NotFoundException('Event not found');
  }

  if (event.creatorId !== userId && role !== 'ADMIN') {
    throw new ForbiddenException('You are not allowed to delete this event');
  }

  return this.prisma.event.delete({
    where: { id: eventId },
  });
}

  async count() {
    return this.prisma.event.count();
  }
}
