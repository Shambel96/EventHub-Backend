import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UploadsService } from '../../uploads/uploads.service';

@Injectable()
export class EventImagesService {
  constructor(
    private prisma: PrismaService,
    private uploadsService: UploadsService,
  ) {}

async uploadEventImages(eventId: string, userId: string, files: Express.Multer.File[], role?: string) {
      await this.checkOwnership(eventId, userId, role);

  const savedImages: { id: string; url: string; isFeatured: boolean; eventId: string; }[] = [];

  for (const file of files) {
    const url = await this.uploadsService.uploadImage(file, 'events');

    const image = await this.prisma.eventImage.create({
      data: {
        eventId,
        url,
        isFeatured: false,
      },
    });

    savedImages.push(image);
  }

  return savedImages;
}
async checkOwnership(eventId: string, userId: string, role?: string) {
  const event = await this.prisma.event.findUnique({
    where: { id: eventId },
  });

  if (!event) {
    throw new NotFoundException('Event not found');
  }

  if (event.creatorId !== userId && role !== 'ADMIN') {
    throw new ForbiddenException('You are not allowed to modify this event');
  }

  return event;
}

async setFeaturedImage(imageId: string, userId: string, eventId: string, role?: string) {
  const image = await this.prisma.eventImage.findUnique({
    where: { id: imageId },
  });

  if (!image || image.eventId !== eventId) throw new NotFoundException('Image not found');

  // check ownership
  await this.checkOwnership(eventId, userId, role);

  const [, featured] = await this.prisma.$transaction([
    this.prisma.eventImage.updateMany({ where: { eventId }, data: { isFeatured: false } }),
    this.prisma.eventImage.update({ where: { id: imageId }, data: { isFeatured: true } }),
  ]);
  return featured;
}

async deleteImage(imageId: string, userId: string, eventId: string, role?: string) {
  const image = await this.prisma.eventImage.findUnique({
    where: { id: imageId },
  });

  if (!image || image.eventId !== eventId) throw new NotFoundException('Image not found');

  await this.checkOwnership(eventId, userId, role);

  return this.prisma.eventImage.delete({
    where: { id: imageId },
  });
}
}
