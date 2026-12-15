import { config } from '../config.js';
import { escapeHtml, escapeHtmlAttribute } from './html.js';

function rawContact(): string | null {
  return config.ownerContact?.trim() || null;
}

export function ownerContactLabel(): string {
  return rawContact() ?? `the owner (ID ${config.ownerId})`;
}

export function ownerContactUrl(): string {
  const contact = rawContact();
  if (contact && /^@[A-Za-z0-9_]{3,}$/.test(contact)) {
    return `https://t.me/${contact.slice(1)}`;
  }
  if (contact && /^(?:https?:\/\/|tg:\/\/)/i.test(contact)) {
    return contact;
  }
  return `tg://user?id=${config.ownerId}`;
}

export function ownerContactHtml(): string {
  return `<a href="${escapeHtmlAttribute(ownerContactUrl())}">${escapeHtml(ownerContactLabel())}</a>`;
}

export function whitelistHintHtml(): string {
  return `Contact ${ownerContactHtml()} to get whitelisted.`;
}

export function whitelistHintPlain(): string {
  return `Not whitelisted. Contact ${ownerContactLabel()} to get whitelisted.`;
}
