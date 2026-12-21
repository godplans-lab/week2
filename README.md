# Andaluz AI – Week 2

Copy of the andaluzai.com website and administrator panel as of 22 December 2026 (end of week 2).

## What is new since week 1

- Persistent conversation memory (optional, with consent): visitor chats kept for 7 days, the administrator's own chats kept forever (`api/lib-memory.php`, `api/memory.php`)
- "Hacker attacks" section in the admin panel, translated by visitor IP (`js/admin-security.js`)
- Social media analysis improvements (`api/link.php`)
- Professional admin redesign preview (`admin-preview.html`, `css/admin-pro.css`, `js/admin-pro.js`)
- New button colour: navy #26364A with white text on all "Talk to the agent" and "Explore the agents" buttons (web and mobile, current and future agents)

## What is in this repository

| Path | What it is |
|---|---|
| `index.html`, `agents.html`, `contact.html`, `privacy.html`, `preview.html` | Public website pages |
| `admin.html` | Administrator panel (sign-in, agents, rules, settings, status, hacker attacks) |
| `admin-preview.html` | Preview of the redesigned administrator panel |
| `css/`, `js/`, `images/` | Styles, front-end scripts (chat, search, translations, memory consent) and pictures |
| `api/` | PHP back end: chat engine (`chemist.php`), agents (`lib-agents.php`), storage (`lib-store.php`), admin API (`admin-api.php`), conversation memory (`lib-memory.php`, `memory.php`), social media reader (`link.php`), agent prompts (`*-prompt.md`) |
| `send-contact.php` | Contact form mailer (PHPMailer) |

## Not included (kept on the server only)

- `api/config.php` – API keys. Copy `api/config.example.php` to `api/config.php` and fill in the keys.
- `mail-config.php` – mailbox password. Copy `mail-config.example.php` to `mail-config.php`.
- `api/private/` – administrator accounts, sessions, chat logs, visitor memory, backups and uploaded media. Created automatically by the site.
- `api/shares/*.json` – chats shared by visitors.
- `vendor/` – run `composer install`.
