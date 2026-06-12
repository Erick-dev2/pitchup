import { Router } from 'express';
import { requireAuth, checkAccountStatus } from '../middleware/auth';
import {
  getMe, updateMe, getPublicProfile, uploadPhoto,
  getUserStats, getUserEvents, getRanking, getEloHistory,
  searchUsers, getFriends, getPendingRequests,
  sendFriendRequest, respondFriendRequest, removeFriend,
} from '../controllers/users.controller';

export const usersRouter = Router();

usersRouter.get('/ranking', getRanking);
usersRouter.get('/search', requireAuth, searchUsers);
usersRouter.get('/me', requireAuth, checkAccountStatus, getMe);
usersRouter.put('/me', requireAuth, updateMe);
usersRouter.post('/me/photo', requireAuth, uploadPhoto);
usersRouter.get('/friends', requireAuth, getFriends);
usersRouter.get('/friends/pending', requireAuth, getPendingRequests);
usersRouter.put('/friends/:id/respond', requireAuth, respondFriendRequest);
usersRouter.delete('/friends/:id', requireAuth, removeFriend);
usersRouter.post('/:id/friend', requireAuth, sendFriendRequest);
usersRouter.get('/:id/elo-history', requireAuth, getEloHistory);
usersRouter.get('/:id/profile', requireAuth, getPublicProfile);
usersRouter.get('/:id/stats', requireAuth, getUserStats);
usersRouter.get('/:id/events', requireAuth, getUserEvents);
