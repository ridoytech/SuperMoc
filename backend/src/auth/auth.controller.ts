import { Body, Controller, Patch, Post } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() body: { name: string; phone: string; password: string }) {
    return this.authService.register(body);
  }

  @Post('login')
  login(@Body() body: { phone: string; password: string }) {
    return this.authService.login(body);
  }

  @Post('enter')
  enter(@Body() body: { name: string; phone: string; password: string }) {
    return this.authService.enter(body);
  }

  @Post('google')
  googleLogin(@Body() body: { credential: string }) {
    return this.authService.googleLogin(body);
  }

  @Patch('profile')
  updateProfile(@Body() body: { userId: number; name: string }) {
    return this.authService.updateProfile(body);
  }
}
