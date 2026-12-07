
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../../users/users.service';

import { PrismaService } from '../../prisma/prisma.service';

interface SessionClaims {
  sub: string;
  iat: number;
  exp: number;
  jti?: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private usersService: UsersService,
    private prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: SessionClaims) {
    // Tokens issued before session IDs were introduced have a signed issue and expiry time.
    const sessionId = payload.jti ?? `legacy:${payload.sub}:${payload.iat}:${payload.exp}`;
    const [user, revoked] = await Promise.all([
      this.usersService.findById(payload.sub),
      this.prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "revoked_sessions" WHERE "id" = ${sessionId}`,
    ]);
    if (revoked.length) throw new UnauthorizedException('Session signed out');

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (user.status !== 'ACTIVE') throw new UnauthorizedException('Account is inactive');

    return {
      id: user.id,
      sessionId,
      expiresAt: new Date(payload.exp * 1000),
      email: user.email,
      role: user.role,
    };
  }
}
