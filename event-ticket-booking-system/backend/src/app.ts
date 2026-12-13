import express, { type Request, type Response } from 'express';
import { corsMiddleware } from './common/middleware/cors.middleware';
import { authRouter } from './modules/auth/auth.routes';
import { bookingRouter } from './modules/bookings/bookings.routes';
import { eventRouter } from './modules/events/events.routes';

export const app = express();

app.use(corsMiddleware);
app.use(express.json());

app.get('/health', (_request: Request, response: Response) => {
  response.status(200).json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/events', eventRouter);
app.use('/api/bookings', bookingRouter);
