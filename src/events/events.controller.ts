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
