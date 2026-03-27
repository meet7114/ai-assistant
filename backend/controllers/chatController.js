const groq = require('../config/openai');
const Chat = require('../models/Chat');
const crypto = require('crypto');

// @desc    Send message and get AI response
// @route   POST /api/chat
// @access  Private
const sendMessage = async (req, res) => {
  try {
    const { message, chatId } = req.body;
    const userId = req.user.id;

    if (!message || message.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Message cannot be empty'
      });
    }

    let chat;
    let conversationHistory = [];

    // If chatId provided, load existing chat history
    if (chatId) {
      chat = await Chat.findOne({ _id: chatId, user: userId });
      if (chat) {
        // Get last 10 messages for context (to limit token usage)
        conversationHistory = chat.messages.slice(-10).map(msg => ({
          role: msg.role,
          content: msg.content
        }));
      }
    }

    // If no chat found, create new one
    if (!chat) {
      chat = new Chat({
        user: userId,
        title: message.slice(0, 50) + (message.length > 50 ? '...' : ''),
        messages: []
      });
    }

    // Add user message to history
    chat.messages.push({
      role: 'user',
      content: message.trim()
    });

    // System message for study assistant context
    const systemMessage = {
      role: 'system',
      content: `You are an AI Smart Study Assistant, designed to help students with their learning journey. You should:
1. Provide clear, accurate, and educational answers
2. Break down complex topics into easy-to-understand explanations
3. Use examples and analogies when helpful
4. Be encouraging and supportive
5. Format code blocks properly when showing code
6. Use markdown formatting for better readability
7. If you don't know something, admit it honestly
8. Ask follow-up questions to better understand the student's needs`
    };

    // Prepare messages for OpenAI
    const messages = [
      systemMessage,
      ...conversationHistory,
      { role: 'user', content: message.trim() }
    ];

    // Call Groq API
    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: messages,
      max_tokens: 2000,
      temperature: 0.7,
    });

    const aiResponse = completion.choices[0].message.content;

    // Add AI response to chat
    chat.messages.push({
      role: 'assistant',
      content: aiResponse
    });

    // Save chat
    await chat.save();

    res.status(200).json({
      success: true,
      data: {
        chatId: chat._id,
        title: chat.title,
        response: aiResponse,
        messages: chat.messages
      }
    });

  } catch (error) {
    console.error('Chat error:', error);
    
    // Handle specific OpenAI errors
    if (error.response) {
      return res.status(500).json({
        success: false,
        message: 'AI service error',
        error: error.response.data?.error?.message || 'Failed to get AI response'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Failed to process message',
      error: error.message
    });
  }
};

// @desc    Get all chats for user
// @route   GET /api/chat
// @access  Private
const getChats = async (req, res) => {
  try {
    const chats = await Chat.find({ user: req.user.id })
      .sort({ isPinned: -1, updatedAt: -1 })
      .select('title createdAt updatedAt isPinned shareToken')
      .limit(50);

    res.status(200).json({
      success: true,
      data: {
        chats,
        count: chats.length
      }
    });

  } catch (error) {
    console.error('Get chats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch chats',
      error: error.message
    });
  }
};

// @desc    Get single chat with messages
// @route   GET /api/chat/:id
// @access  Private
const getChat = async (req, res) => {
  try {
    const chat = await Chat.findOne({ 
      _id: req.params.id, 
      user: req.user.id 
    });

    if (!chat) {
      return res.status(404).json({
        success: false,
        message: 'Chat not found'
      });
    }

    res.status(200).json({
      success: true,
      data: {
        chat
      }
    });

  } catch (error) {
    console.error('Get chat error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch chat',
      error: error.message
    });
  }
};

// @desc    Clear all chats for user
// @route   DELETE /api/chat
// @access  Private
const clearChats = async (req, res) => {
  try {
    await Chat.deleteMany({ user: req.user.id });

    res.status(200).json({
      success: true,
      message: 'All chats cleared successfully'
    });

  } catch (error) {
    console.error('Clear chats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear chats',
      error: error.message
    });
  }
};

// @desc    Delete single chat
// @route   DELETE /api/chat/:id
// @access  Private
const deleteChat = async (req, res) => {
  try {
    const chat = await Chat.findOneAndDelete({ 
      _id: req.params.id, 
      user: req.user.id 
    });

    if (!chat) {
      return res.status(404).json({
        success: false,
        message: 'Chat not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Chat deleted successfully'
    });

  } catch (error) {
    console.error('Delete chat error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete chat',
      error: error.message
    });
  }
};

// @desc    Rename chat
// @route   PATCH /api/chat/:id/rename
// @access  Private
const renameChat = async (req, res) => {
  try {
    const { title } = req.body;
    
    if (!title || title.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Title cannot be empty'
      });
    }

    const chat = await Chat.findOneAndUpdate(
      { _id: req.params.id, user: req.user.id },
      { title: title.trim() },
      { new: true }
    );

    if (!chat) {
      return res.status(404).json({
        success: false,
        message: 'Chat not found'
      });
    }

    res.status(200).json({
      success: true,
      data: { chat }
    });

  } catch (error) {
    console.error('Rename chat error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to rename chat',
      error: error.message
    });
  }
};

// @desc    Toggle pin chat
// @route   PATCH /api/chat/:id/pin
// @access  Private
const togglePinChat = async (req, res) => {
  try {
    const chat = await Chat.findOne({ _id: req.params.id, user: req.user.id });

    if (!chat) {
      return res.status(404).json({
        success: false,
        message: 'Chat not found'
      });
    }

    chat.isPinned = !chat.isPinned;
    await chat.save();

    res.status(200).json({
      success: true,
      data: { isPinned: chat.isPinned }
    });

  } catch (error) {
    console.error('Toggle pin error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle pin',
      error: error.message
    });
  }
};

// @desc    Share chat
// @route   PATCH /api/chat/:id/share
// @access  Private
const shareChat = async (req, res) => {
  try {
    const chat = await Chat.findOne({ _id: req.params.id, user: req.user.id });

    if (!chat) {
      return res.status(404).json({
        success: false,
        message: 'Chat not found'
      });
    }

    if (!chat.shareToken) {
      chat.shareToken = crypto.randomBytes(16).toString('hex');
      await chat.save();
    }

    const shareUrl = `${req.protocol}://${req.get('host')}/shared/${chat.shareToken}`;

    res.status(200).json({
      success: true,
      data: { 
        shareToken: chat.shareToken,
        shareUrl
      }
    });

  } catch (error) {
    console.error('Share chat error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to share chat',
      error: error.message
    });
  }
};

// @desc    Send message (incognito - no history saved)
// @route   POST /api/chat/incognito
// @access  Private
const sendIncognitoMessage = async (req, res) => {
  try {
    const { message, conversationHistory } = req.body;

    if (!message || message.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Message cannot be empty'
      });
    }

    const systemMessage = {
      role: 'system',
      content: `You are an AI Smart Study Assistant, designed to help students with their learning journey. You should:
1. Provide clear, accurate, and educational answers
2. Break down complex topics into easy-to-understand explanations
3. Use examples and analogies when helpful
4. Be encouraging and supportive
5. Format code blocks properly when showing code
6. Use markdown formatting for better readability
7. If you don't know something, admit it honestly
8. Ask follow-up questions to better understand the student's needs`
    };

    const messages = [
      systemMessage,
      ...(conversationHistory || []).slice(-10).map(msg => ({
        role: msg.role,
        content: msg.content
      })),
      { role: 'user', content: message.trim() }
    ];

    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: messages,
      max_tokens: 2000,
      temperature: 0.7,
    });

    const aiResponse = completion.choices[0].message.content;

    res.status(200).json({
      success: true,
      data: {
        response: aiResponse
      }
    });

  } catch (error) {
    console.error('Incognito chat error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process message',
      error: error.message
    });
  }
};

// @desc    Get shared chat
// @route   GET /api/chat/shared/:token
// @access  Public
const getSharedChat = async (req, res) => {
  try {
    const chat = await Chat.findOne({ shareToken: req.params.token })
      .select('title messages createdAt');

    if (!chat) {
      return res.status(404).json({
        success: false,
        message: 'Shared chat not found'
      });
    }

    res.status(200).json({
      success: true,
      data: { chat }
    });

  } catch (error) {
    console.error('Get shared chat error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get shared chat',
      error: error.message
    });
  }
};

module.exports = {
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
};
