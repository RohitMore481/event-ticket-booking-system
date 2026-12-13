import { Router } from 'express';
import { authenticate, requireAdmin } from '../../common/middleware/auth.middleware';
import {
  add,
  create,
  list,
  remove,
  search,
  update,
} from './events.controller';
import { createForEvent } from '../bookings/bookings.controller';

export const eventRouter = Router();

eventRouter.use(authenticate);

eventRouter.post('/', requireAdmin, create);
eventRouter.get('/', list);
eventRouter.get('/search', search);
eventRouter.post('/:id/book', createForEvent);
eventRouter.put('/:id', requireAdmin, update);
eventRouter.delete('/:id', requireAdmin, remove);
eventRouter.post('/:id/add-seats', requireAdmin, add);
