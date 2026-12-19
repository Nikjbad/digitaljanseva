import { Router } from 'express';
import { AIConversation, GovernmentForm, KnowledgeDocument } from '../database/models.js';
import { aiRateLimiter, authenticate, optionalAuth } from '../middleware/auth.js';
import { asyncHandler, sendSuccess } from '../utils/errors.js';
import { generateAICompletion, isAIConfigured, scoreChunkRelevance } from '../services/ai.service.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/status', optionalAuth, asyncHandler(async (_req, res) => {
  sendSuccess(res, {
    configured: isAIConfigured(),
    provider: env.aiProvider,
    model: env.aiModel || null,
  });
}));

router.use(authenticate);

router.post('/chat', aiRateLimiter, asyncHandler(async (req, res) => {
  const { conversationId, message, language = 'en' } = req.body;
  if (!String(message || '').trim()) return sendSuccess(res, { error: 'Message required' }, { statusCode: 400 });

  let conv = conversationId ? await AIConversation.findOne({ _id: conversationId, userId: req.user.id }) : null;
  if (!conv) {
    conv = await AIConversation.create({
      userId: req.user.id,
      title: String(message).slice(0, 60),
      language,
      messages: [],
    });
  }

  conv.messages.push({ role: 'user', content: String(message) });

  const [kbDocs, forms] = await Promise.all([
    KnowledgeDocument.find({ isVerified: true }).lean(),
    GovernmentForm.find({ status: 'PUBLISHED', deletedAt: null }).limit(30).lean(),
  ]);

  const candidates = [];
  for (const doc of kbDocs) {
    for (const ch of doc.chunks || []) {
      const score = scoreChunkRelevance(message, ch.content, doc.title);
      if (score > 0) {
        candidates.push({
          title: doc.title,
          sourceUrl: doc.sourceUrl,
          lastVerifiedAt: doc.lastVerifiedAt ? new Date(doc.lastVerifiedAt).toISOString().slice(0, 10) : null,
          excerpt: ch.content.slice(0, 420),
          score,
        });
      }
    }
  }
  for (const f of forms) {
    const excerpt = `${f.shortDescription} Eligibility: ${f.eligibilityRules} Govt Fee: INR ${f.govtFee}. Service Fee: INR ${f.serviceCharge}. ${f.instructions}`;
    const score = scoreChunkRelevance(message, excerpt, f.title);
    if (score > 0) {
      candidates.push({
        title: f.title,
        sourceUrl: f.officialUrl,
        lastVerifiedAt: f.lastVerifiedAt ? new Date(f.lastVerifiedAt).toISOString().slice(0, 10) : null,
        excerpt: excerpt.slice(0, 420),
        score,
      });
    }
  }

  const topSources = candidates.sort((a, b) => b.score - a.score).slice(0, 4);
  const recentMsgs = conv.messages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
  const reply = await generateAICompletion({ messages: recentMsgs, language, contextSources: topSources });

  conv.messages.push({
    role: 'assistant',
    content: reply.content,
    sourcesJson: topSources,
    provider: reply.provider,
    model: reply.model,
  });
  await conv.save();

  const savedMsg = conv.messages[conv.messages.length - 1];
  sendSuccess(res, { conversationId: conv._id.toString(), message: savedMsg, sources: topSources });
}));

export default router;
