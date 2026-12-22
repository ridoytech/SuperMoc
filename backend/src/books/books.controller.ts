import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { BooksService } from './books.service';

@Controller('books')
export class BooksController {
  constructor(private readonly books: BooksService) {}

  @Get()
  listBooks(@Query('userId') userId?: string) {
    return this.books.listBooks(userId ? Number(userId) : undefined);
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
