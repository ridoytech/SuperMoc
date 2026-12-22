import { Body, Controller, Get, Param, Put, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { BooksService } from './books.service';

@Controller('books')
export class BooksController {
  constructor(private readonly books: BooksService) {}

  @Get()
  listBooks(@Query('userId') userId?: string) {
    return this.books.listBooks(userId ? Number(userId) : undefined);
  }

  @Get(':slug/pdf')
  async streamPdf(@Param('slug') slug: string, @Res() res: Response) {
    const { buffer, filename } = await this.books.fetchSignedPdf(slug);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buffer);
  }

  @Get(':slug')
  getBook(@Param('slug') slug: string, @Query('userId') userId?: string) {
    return this.books.getBook(slug, userId ? Number(userId) : undefined);
  }

  @Put(':slug/state')
  saveState(
    @Param('slug') slug: string,
    @Body()
    body: {
      userId: number;
      lastPage?: number;
      totalPages?: number;
      bookmarks?: any[];
      marks?: any[];
      penStrokes?: any[];
    },
  ) {
    return this.books.saveBookState(slug, body);
  }
}
