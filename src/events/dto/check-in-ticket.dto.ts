import { IsUUID } from 'class-validator';

export class CheckInTicketDto {
  @IsUUID('4')
  code!: string;
}
