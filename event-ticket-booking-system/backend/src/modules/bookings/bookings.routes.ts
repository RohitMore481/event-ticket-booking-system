import { Router } from 'express';
import { authenticate } from '../../common/middleware/auth.middleware';
import { cancel, create, getOne, history } from './bookings.controller';

export const bookingRouter = Router();

bookingRouter.use(authenticate);

bookingRouter.post('/', create);
bookingRouter.get('/', history);
bookingRouter.get('/me', history);
bookingRouter.get('/:id', getOne);
bookingRouter.post('/:id/cancel', cancel);
