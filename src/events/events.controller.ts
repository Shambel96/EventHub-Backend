import {
  Body,
  Controller,
  Post,
  Req,
  Get,
  Param,
  Query,
  Patch,
  Delete,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventPageQueryDto } from './dto/event-page-query.dto';
import { CheckInTicketDto } from './dto/check-in-ticket.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {Public} from '../common/decorators/public.decorator';
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}
  @Public()
  @Get()
  findAll() {
    return this.eventsService.findAll();
  }

  @Public()
  @Get('paginated')
  findPage(@Query() query: EventPageQueryDto) {
    return this.eventsService.findPage(query);
  }

  @Public()
  @Get('count')
  async count() {
    const count = await this.eventsService.count();
    return { total: count };
  }

  @UseGuards(JwtAuthGuard)
  @Get('mine')
  findMine(@CurrentUser() user: { id: string }) {
    return this.eventsService.findByCreator(user.id);
  }

  @Get('tickets')
  findMyTickets(@CurrentUser() user: { id: string }) {
    return this.eventsService.findTickets(user.id);
  }

  @Get(':id/ticket')
  findMyTicket(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    return this.eventsService.findTicket(id, user.id);
  }

  @Post(':id/ticket')
  reserveTicket(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    return this.eventsService.reserveTicket(id, user.id);
  }

  @Post(':id/tickets/check-in')
  checkIn(
    @Param('id') id: string,
    @Body() { code }: CheckInTicketDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.eventsService.checkIn(id, code.toLowerCase(), user.id);
  }

// get single event by id
  @Public()
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.eventsService.findOne(id);
  }
  @UseGuards(JwtAuthGuard)
  @Get('creator/:id')
  findByCreator(@Param('id') creatorId: string) {
    return this.eventsService.findByCreator(creatorId);
  }

  // @Post()
  // @UseGuards(JwtAuthGuard)
  // create(@CurrentUser() user, @Body() dto: CreateEventDto) {
  //   if (user.role !== 'ADMIN') {
  //     throw new ForbiddenException('Only admins can create events');
  //   }

  //   return this.eventsService.create(user.id, dto);
  // }
  @Post()
@UseGuards(JwtAuthGuard)
create(@CurrentUser() user, @Body() dto: CreateEventDto) {
  return this.eventsService.create(user.id, dto);
}

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(@Param('id') id: string, @Req() req, @Body() dto: UpdateEventDto) {
    const userId = req.user.id;

    return this.eventsService.update(id, userId, dto, req.user.role);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(@Param('id') id: string, @Req() req) {
    const userId = req.user.id;

    return this.eventsService.remove(id, userId, req.user.role);
  }
}
