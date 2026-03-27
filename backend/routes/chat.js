const express = require('express');
const router = express.Router();
const { 
  sendMessage, 
  getChats, 
  getChat, 
  clearChats, 
  deleteChat,
  renameChat,
  togglePinChat,
  shareChat,
  getSharedChat,
  sendIncognitoMessage
} = require('../controllers/chatController');
const { protect } = require('../middleware/auth');

// Public route for shared chats
router.get('/shared/:token', getSharedChat);

// All other routes are protected
router.use(protect);

// Incognito chat route (no history saved)
router.post('/incognito', sendIncognitoMessage);

// Chat routes
router.route('/')
  .get(getChats)
  .delete(clearChats);

router.route('/:id')
  .get(getChat)
  .delete(deleteChat);

router.post('/', sendMessage);

router.patch('/:id/rename', renameChat);
router.patch('/:id/pin', togglePinChat);
router.patch('/:id/share', shareChat);

module.exports = router;
