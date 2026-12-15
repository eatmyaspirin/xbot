import type { Bot } from 'grammy';
import type { Chat, User } from 'grammy/types';

import { logger } from '../logger.js';
import {
  isChatAllowed,
  isInlineUserGateEnabled,
  isOwner,
  isUserAllowed,
  moveAllowedChat,
} from '../services/access.js';
import {
  recordInlineQuery,
  recordMessage,
  touchChat,
  touchUser,
} from '../services/stats.js';
import type { ChatInput, UserInput } from '../storage/statsStore.js';
import { isCarouselControl } from '../utils/callback.js';
import {
  ownerContactHtml,
  ownerContactLabel,
  whitelistHintPlain,
} from '../utils/contact.js';
import { chatTitle } from '../utils/telegram.js';

function toUser(user: User): UserInput {
  return {
    id: user.id,
    username: user.username,
    firstName: user.first_name,
    lastName: user.last_name,
  };
}

function toChat(chat: Chat): ChatInput {
  return {
    id: chat.id,
    type: chat.type,
    title: chatTitle(chat),
    username:
      'username' in chat && typeof chat.username === 'string'
        ? chat.username
        : undefined,
  };
}

function notApprovedHtml(userId: number | undefined): string {
  if (userId !== undefined) {
    return `Your account is not approved. Your user ID is <code>${userId}</code>. Contact ${ownerContactHtml()} to get whitelisted, or ask them to run <code>/allowuser ${userId}</code>.`;
  }
  return `Your account is not approved. Contact ${ownerContactHtml()} to get whitelisted.`;
}

export function registerAccessMiddleware(bot: Bot): void {
  bot.use(async (ctx, next) => {
    // Inline queries have no chat ID, so they are controlled by the user
    // allowlist instead.
    const inlineGate = isInlineUserGateEnabled();

    if (ctx.inlineQuery) {
      const userId = ctx.from?.id;
      const allowed =
        !inlineGate ||
        (userId !== undefined &&
          (isOwner(userId) || isUserAllowed(userId)));

      if (allowed) {
        if (ctx.from && userId !== undefined) {
          touchUser(toUser(ctx.from));
          recordInlineQuery(userId);
        }
        await next();
      } else {
        await ctx
          .answerInlineQuery([], {
            cache_time: 0,
            button: {
              text: 'Not whitelisted - tap for contact',
              start_parameter: 'access',
            },
          })
          .catch(() => {});
      }
      return;
    }

    // Inline gallery buttons also have no chat ID. Anyone can navigate an
    // existing inline gallery; creating new inline results stays gated.
    if (ctx.inlineMessageId) {
      const userId = ctx.from?.id;
      if (
        ctx.from &&
        userId !== undefined &&
        (isOwner(userId) || isUserAllowed(userId))
      ) {
        touchUser(toUser(ctx.from));
      }
      await next();
      return;
    }

    const chat = ctx.chat;
    if (!chat) {
      await next();
      return;
    }

    const userId = ctx.from?.id;

    // Keep an allowlisted group working after Telegram upgrades it to a
    // supergroup and changes its chat ID.
    const migratedTo = ctx.message?.migrate_to_chat_id;
    if (migratedTo && isChatAllowed(chat.id)) {
      await moveAllowedChat(chat.id, migratedTo).catch((error: unknown) => {
        logger.warn('Could not migrate allowed chat ID', { error });
      });
    }

    // The owner bypasses both allowlists so they can manage any chat.
    if (isOwner(userId)) {
      if (ctx.from) touchUser(toUser(ctx.from));
      touchChat(toChat(chat));
      if (ctx.message) recordMessage(userId, chat.id);
      await next();
      return;
    }

    const userAllowed = userId !== undefined && isUserAllowed(userId);
    const chatAllowed = chat.type === 'private' || isChatAllowed(chat.id);

    if (userAllowed && chatAllowed) {
      if (ctx.from) touchUser(toUser(ctx.from));
      touchChat(toChat(chat));
      if (ctx.message) recordMessage(userId, chat.id);
      await next();
      return;
    }

    if (ctx.callbackQuery) {
      // Any user can operate prev/next, grid/carousel and hide-text controls
      // on a gallery in an allowed chat. Album and download stay restricted.
      if (chatAllowed && isCarouselControl(ctx.callbackQuery.data)) {
        await next();
        return;
      }

      const message = chatAllowed
        ? whitelistHintPlain()
        : `This chat is not whitelisted. Contact ${ownerContactLabel()} to get whitelisted.`;
      await ctx
        .answerCallbackQuery({ text: message, show_alert: true })
        .catch(() => {});
      return;
    }

    if (chat.type === 'private') {
      await ctx
        .reply(notApprovedHtml(userId), { parse_mode: 'HTML' })
        .catch(() => {});
    }

    logger.debug('Blocked update from unauthorized account or chat', {
      chatId: chat.id,
      userId,
      chatAllowed,
      userAllowed,
      type: chat.type,
    });
  });
}
