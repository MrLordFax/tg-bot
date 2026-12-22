import { api, fetch, InputFile, cache, kv } from 'sdk';
import { makeBot } from '../lib/bot.js';

export default async function (message) {
  return makeBot({ api, fetch, InputFile, cache, kv }).message(message);
}
