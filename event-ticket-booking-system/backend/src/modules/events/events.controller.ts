import type { Request, Response } from 'express';
import { formatZodError } from '../../common/validation/zod-error';
import {
  addSeats,
  createEvent,
  deleteEvent,
  DuplicateEventCodeError,
  EventNotFoundError,
  listUpcomingEvents,
  searchEvents,
  updateEvent,
} from './events.service';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamSchema,
  eventSearchSchema,
  updateEventSchema,
} from './validators/event.validators';

export async function create(request: Request, response: Response): Promise<void> {
  const result = createEventSchema.safeParse(request.body);

  if (!result.success) {
    response.status(400).json(formatZodError(result.error));
    return;
  }

  try {
    const event = await createEvent(result.data);
    response.status(201).json({ event });
  } catch (error) {
    if (error instanceof DuplicateEventCodeError) {
      response.status(409).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: 'Internal server error' });
  }
}

export async function update(request: Request, response: Response): Promise<void> {
  const params = eventIdParamSchema.safeParse(request.params);
  if (!params.success) {
    response.status(400).json(formatZodError(params.error));
    return;
  }

  const body = updateEventSchema.safeParse(request.body);
  if (!body.success) {
    response.status(400).json(formatZodError(body.error));
    return;
  }

  try {
    const event = await updateEvent(params.data.id, body.data);
    response.status(200).json({ event });
  } catch (error) {
    if (error instanceof DuplicateEventCodeError) {
      response.status(409).json({ error: error.message });
      return;
    }

    if (error instanceof EventNotFoundError) {
      response.status(404).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: 'Internal server error' });
  }
}

export async function remove(request: Request, response: Response): Promise<void> {
  const params = eventIdParamSchema.safeParse(request.params);
  if (!params.success) {
    response.status(400).json(formatZodError(params.error));
    return;
  }

  try {
    await deleteEvent(params.data.id);
    response.status(204).send();
  } catch (error) {
    if (error instanceof EventNotFoundError) {
      response.status(404).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: 'Internal server error' });
  }
}

export async function list(request: Request, response: Response): Promise<void> {
  const events = await listUpcomingEvents();
  response.status(200).json({ events });
}

export async function search(request: Request, response: Response): Promise<void> {
  const result = eventSearchSchema.safeParse(request.query);

  if (!result.success) {
    response.status(400).json(formatZodError(result.error));
    return;
  }

  const events = await searchEvents(result.data);
  response.status(200).json({ events });
}

export async function add(request: Request, response: Response): Promise<void> {
  const body = addSeatsSchema.safeParse(request.body);
  if (!body.success) {
    response.status(400).json(formatZodError(body.error));
    return;
  }

  const params = eventIdParamSchema.safeParse(request.params);
  if (!params.success) {
    response.status(400).json(formatZodError(params.error));
    return;
  }

  try {
    const event = await addSeats(params.data.id, body.data);
    response.status(200).json({ event });
  } catch (error) {
    if (error instanceof EventNotFoundError) {
      response.status(404).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: 'Internal server error' });
  }
}
