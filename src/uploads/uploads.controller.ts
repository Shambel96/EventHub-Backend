import { Controller, FileTypeValidator, ParseFilePipe, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { UploadsService } from './uploads.service';

@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('profile-image')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async uploadProfileImage(
    @UploadedFile(new ParseFilePipe({
      validators: [new FileTypeValidator({ fileType: /^image\//, errorMessage: 'Choose a valid image file.' })],
    })) file: Express.Multer.File,
  ) {
    const url = await this.uploadsService.uploadImage(file, 'profiles');
    return { url };
  }
}
