const Conversation = require('../models/Conversation');
const ChatMessage = require('../models/ChatMessage');
const User = require('../models/User');
const { sendSuccess, sendError } = require('../utils/responseFormatter');
const { emitToUser } = require('../sockets/socketManager');
const { canAccessProperty, toIdString } = require('../utils/propertyScope');

const isParticipant = (conv, userId) =>
  Array.isArray(conv?.participants) &&
  conv.participants.some((p) => toIdString(p) === String(userId));

const authorizeConversationAccess = (req, res, conv) => {
  if (!conv || conv.isArchived) {
    sendError(res, 'Conversation not found', 404, 'NOT_FOUND');
    return false;
  }

  // Platform owners retain audit/platform access
  if (req.user.isPlatformAdmin || req.user.primaryRole === 'PLATFORM_OWNER') {
    return true;
  }

  // Organisation isolation
  const userOrg = toIdString(req.currentOrganisationId || req.user.organisationId);
  const convOrg = toIdString(conv.organisationId);
  if (userOrg && convOrg && convOrg !== userOrg) {
    sendError(res, 'Tenant Isolation Violation: Conversation belongs to another organisation.', 403, 'TENANT_VIOLATION');
    return false;
  }

  // Property-level isolation (when conversation is bound to a property)
  if (conv.propertyId && !canAccessProperty(req, conv.propertyId)) {
    sendError(res, 'Access Denied: You are not authorized to access conversations for this property.', 403, 'PROPERTY_SCOPE_DENIED');
    return false;
  }

  // Membership check
  if (!isParticipant(conv, req.user._id)) {
    sendError(res, 'Access Denied: You are not a participant in this conversation.', 403, 'FORBIDDEN');
    return false;
  }

  return true;
};

const listConversations = async (req, res) => {
  try {
    const userId = req.user._id;
    const orgId = req.currentOrganisationId || req.user.organisationId;
    const filter = {
      participants: userId,
      isArchived: false,
    };

    if (orgId && !req.user.isPlatformAdmin) {
      filter.organisationId = orgId;
    }

    // Scope conversations strictly by property when user is property-scoped or filtering by property
    if (req.currentPropertyId && !req.user.isPlatformAdmin) {
      filter.$or = [
        { propertyId: req.currentPropertyId },
        { propertyId: null },
      ];
    } else if (Array.isArray(req.allowedPropertyIds) && req.allowedPropertyIds.length > 0) {
      filter.$or = [
        { propertyId: { $in: req.allowedPropertyIds } },
        { propertyId: null },
      ];
    }

    let conversations = await Conversation.find(filter)
      .populate('participants', 'firstName lastName email primaryRole avatar')
      .populate('propertyId', 'name code propertyType')
      .sort({ updatedAt: -1 });

    // If user has no conversations yet, auto-create a scoped welcome support channel within the SAME org
    if (conversations.length === 0) {
      const sameOrgAdmin = orgId
        ? await User.findOne({
            organisationId: orgId,
            primaryRole: 'ORGANISATION_OWNER',
            isDeleted: false,
            _id: { $ne: userId },
          })
        : null;

      const adminUser =
        sameOrgAdmin ||
        (await User.findOne({
          isPlatformAdmin: true,
          isDeleted: false,
          _id: { $ne: userId },
        }));

      if (adminUser) {
        const welcomeText = 'Welcome to the PMS live communications channel. How can we assist you today?';
        const welcomeConv = await Conversation.create({
          organisationId: orgId || null,
          propertyId: req.currentPropertyId || req.user.propertyId || null,
          title: 'Management Support Desk',
          conversationType: 'SUPPORT',
          participants: [userId, adminUser._id],
          lastMessage: {
            text: welcomeText,
            senderId: adminUser._id,
            senderName: `${adminUser.firstName} ${adminUser.lastName}`,
            timestamp: new Date(),
          },
        });

        await ChatMessage.create({
          conversationId: welcomeConv._id,
          senderId: adminUser._id,
          senderName: `${adminUser.firstName} ${adminUser.lastName}`,
          text: welcomeText,
        });

        const populated = await Conversation.findById(welcomeConv._id)
          .populate('participants', 'firstName lastName email primaryRole avatar')
          .populate('propertyId', 'name code propertyType');

        conversations = populated ? [populated] : [welcomeConv];
      }
    }

    return sendSuccess(res, 'Conversations fetched', conversations);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const createConversation = async (req, res) => {
  try {
    const { participantId, title, conversationType = 'DIRECT' } = req.body;
    const userId = req.user._id;
    const orgId = req.currentOrganisationId || req.user.organisationId;
    const propId = req.currentPropertyId || req.user.propertyId || null;

    if (participantId && !req.user.isPlatformAdmin) {
      const targetUser = await User.findOne({ _id: participantId, isDeleted: false }).select('organisationId propertyId assignedPropertyIds');
      if (!targetUser) {
        return sendError(res, 'Participant user not found', 404, 'NOT_FOUND');
      }
      if (orgId && targetUser.organisationId && String(targetUser.organisationId) !== String(orgId)) {
        return sendError(res, 'Cannot start conversations across organisations.', 403, 'TENANT_VIOLATION');
      }
    }

    if (conversationType === 'DIRECT' && participantId) {
      const existing = await Conversation.findOne({
        conversationType: 'DIRECT',
        organisationId: orgId || null,
        participants: { $all: [userId, participantId] },
        isArchived: false,
      })
        .populate('participants', 'firstName lastName email primaryRole avatar')
        .populate('propertyId', 'name code propertyType');

      if (existing) {
        return sendSuccess(res, 'Conversation exists', existing);
      }
    }

    const participants = [String(userId)];
    if (participantId && !participants.includes(String(participantId))) {
      participants.push(String(participantId));
    }

    const conv = await Conversation.create({
      organisationId: orgId || null,
      propertyId: propId,
      title: title || 'Direct Chat',
      conversationType,
      participants,
    });

    const populated = await Conversation.findById(conv._id)
      .populate('participants', 'firstName lastName email primaryRole avatar')
      .populate('propertyId', 'name code propertyType');

    return sendSuccess(res, 'Conversation created', populated || conv, null, 201);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const getMessages = async (req, res) => {
  try {
    const { id } = req.params;
    const conv = await Conversation.findById(id);
    if (!authorizeConversationAccess(req, res, conv)) return;

    const messages = await ChatMessage.find({ conversationId: id, isDeleted: false })
      .sort({ createdAt: 1 })
      .limit(100);

    return sendSuccess(res, 'Messages fetched', messages);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const sendMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { text, attachmentUrl, attachmentType } = req.body;
    const cleanText = String(text || '').trim();
    if (!cleanText && !attachmentUrl) {
      return sendError(res, 'Message text or attachment is required', 400, 'VALIDATION_ERROR');
    }

    const conv = await Conversation.findById(id);
    if (!authorizeConversationAccess(req, res, conv)) return;

    const sender = req.user;
    const senderName = `${sender.firstName} ${sender.lastName}`.trim();

    const message = await ChatMessage.create({
      conversationId: id,
      senderId: sender._id,
      senderName,
      senderAvatar: sender.avatar || '',
      text: cleanText,
      attachmentUrl: attachmentUrl || '',
      attachmentType: attachmentType || '',
    });

    await Conversation.findByIdAndUpdate(id, {
      lastMessage: {
        text: cleanText || '[Attachment]',
        senderId: sender._id,
        senderName,
        timestamp: new Date(),
      },
    });

    // Scoped Socket.IO delivery ONLY to conversation participants (no global leak!)
    for (const pid of conv.participants || []) {
      const targetUserId = toIdString(pid);
      if (!targetUserId) continue;
      emitToUser(targetUserId, 'chat.message', message);
      if (targetUserId !== String(sender._id)) {
        emitToUser(targetUserId, 'chat.notification', {
          conversationId: id,
          senderName,
          text: cleanText || '[Attachment]',
        });
      }
    }

    return sendSuccess(res, 'Message sent', message, null, 201);
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

module.exports = {
  listConversations,
  createConversation,
  getMessages,
  sendMessage,
};
