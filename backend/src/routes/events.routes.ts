import { Router } from 'express';
import { requireAuth, requireOrganizer, checkAccountStatus } from '../middleware/auth';
import {
  getEvents, getEventById, createEvent, updateEvent,
  bookEvent, cancelBooking, joinWaitingList,
  checkinPlayer, enterResults, cancelEvent, rateEvent,
} from '../controllers/events.controller';

export const eventsRouter = Router();

eventsRouter.get('/', getEvents);
eventsRouter.get('/:id', requireAuth, getEventById);
eventsRouter.post('/', requireOrganizer, createEvent);
eventsRouter.put('/:id', requireOrganizer, updateEvent);

// Reservas
eventsRouter.post('/:id/book', requireAuth, checkAccountStatus, bookEvent);
eventsRouter.delete('/:id/book', requireAuth, cancelBooking);
eventsRouter.post('/:id/waiting-list', requireAuth, checkAccountStatus, joinWaitingList);

// Organizador / Admin
eventsRouter.post('/:id/checkin', requireOrganizer, checkinPlayer);
eventsRouter.post('/:id/results', requireOrganizer, enterResults);
eventsRouter.post('/:id/cancel', requireOrganizer, cancelEvent);

// Valoraciones post-partido (jugadores que participaron)
eventsRouter.post('/:id/rate', requireAuth, rateEvent);
