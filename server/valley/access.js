import { createHash, timingSafeEqual } from 'node:crypto';
import { GameError } from '../engine/game.js';
import { RateLimiter } from '../passwords.js';

// Only a digest of the random 128-bit invitation is shipped. A server override
// replaces it and invalidates existing admissions without discarding trips.
const invitation = 'e6ca1a92c9818e45ca21cb7cc3de7208bc714d31b2474f4ec328204fa88f45c6';
const hash = (value) => createHash('sha256').update(value).digest('hex');
const digest = (word) => hash('shaft13-v1:' + word);

export class Gate {
  constructor(env, now) {
    this.public = env.SHAFT_13_OPEN === 'public';
    this.enabled = this.public || [undefined, 'playtest', '1'].includes(env.SHAFT_13_OPEN);
    const override = env.SHAFT_13_CODEWORD?.trim();
    this.verifier = override ? digest(override) : invitation;
    this.guesses = new RateLimiter({ max: 5, windowMs: 60000, now });
  }

  stamp(id) {
    return hash('admit:' + id + ':' + this.verifier);
  }

  verify(id, codeword) {
    if (!this.guesses.hit(id).ok) throw new GameError('Give the latch a minute.', 429);
    const word = typeof codeword === 'string' ? codeword.trim() : '';
    if (!word || !timingSafeEqual(Buffer.from(digest(word), 'hex'), Buffer.from(this.verifier, 'hex')))
      throw new GameError('Wrong word. The tape stays on.', 403);
    this.guesses.clear(id);
  }
}
