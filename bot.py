import os
import re
import time
import threading
import requests
import telebot
from telebot.types import InlineKeyboardMarkup, InlineKeyboardButton
from http.server import HTTPServer, BaseHTTPRequestHandler

TOKEN = "7102965557:AAEa-7M_FpCAaj8BCWlupaYmI4VCJcSmdMY"
OWNER_ID = 6281986624

bot = telebot.TeleBot(TOKEN)
user_urls = {}
feedback_map = {}
CAPTION_FOOTER = "\n\n🆘 Если есть проблемы, пишите владельцу: @Mrfaxxx"

# Список рабочих инстансов Cobalt API
COBALT_API = "https://api.cobalt.tools/api/json"

# --- ЗАГЛУШКА ДЛЯ RENDER (чтобы порт был открыт) ---
class HealthCheckHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"Bot is alive!")
    def log_message(self, format, *args):
        pass

def run_web_server():
    port = int(os.environ.get("PORT", 10000))
    server = HTTPServer(("0.0.0.0", port), HealthCheckHandler)
    server.serve_forever()

# Запускаем веб-сервер в фоновом потоке
threading.Thread(target=run_web_server, daemon=True).start()
# --------------------------------------------------

@bot.message_handler(commands=['start', 'help'])
def send_welcome(message):
    text = (
        "👋 *Добро пожаловать!*\n\n"
        "Я продвинутый бот для скачивания видео и фото в максимальном качестве.\n"
        "👑 Владелец бота: @Mrfaxxx\n\n"
        "Отправь мне ссылку (YouTube, TikTok, Instagram, Pinterest, X и др.) "
        "или напиши обращение через /feedback!"
    )
    bot.reply_to(message, text, parse_mode='Markdown')

@bot.message_handler(commands=['feedback', 'support'])
def handle_feedback(message):
    user_text = message.text.replace('/feedback', '').replace('/support', '').strip()
    
    if not user_text:
        bot.reply_to(message, "✍️ Напишите ваш вопрос или отзыв после команды.\nПример: `/feedback Спасибо за бота!`", parse_mode='Markdown')
        return
        
    user_name = message.from_user.first_name
    user_id = message.from_user.id
    username = f" (@{message.from_user.username})" if message.from_user.username else ""
    
    feedback_msg = (
        f"📩 *Новое сообщение обратной связи!*\n\n"
        f"От: [{user_name}](tg://user?id={user_id}){username} (ID: `{user_id}`)\n"
        f"Текст: {user_text}\n\n"
        f"💡 *Чтобы ответить, сделайте Reply (Ответить) на это сообщение!*"
    )
    
    try:
        sent_msg = bot.send_message(OWNER_ID, feedback_msg, parse_mode='Markdown')
        feedback_map[sent_msg.message_id] = user_id
    except Exception as e:
        print(f"Ошибка отправки владельцу: {e}")
            
    bot.reply_to(message, "✅ *Ваше сообщение отправлено владельцу!*", parse_mode='Markdown')

@bot.message_handler(func=lambda msg: msg.chat.id == OWNER_ID and msg.reply_to_message is not None)
def handle_owner_reply(message):
    reply_to_id = message.reply_to_message.message_id
    target_user_id = feedback_map.get(reply_to_id)
    
    if not target_user_id and message.reply_to_message.text:
        match = re.search(r'\(ID:\s*`?(\d+)`?\)', message.reply_to_message.text)
        if match:
            target_user_id = int(match.group(1))

    if target_user_id:
        try:
            bot.send_message(
                target_user_id,
                f"💬 *Ответ от владельца (@Mrfaxxx):*\n\n{message.text}",
                parse_mode='Markdown'
            )
            bot.reply_to(message, "✅ *Ответ успешно отправлен пользователю!*", parse_mode='Markdown')
        except Exception as e:
            bot.reply_to(message, f"❌ Не удалось отправить ответ: {e}", parse_mode='Markdown')
    else:
        bot.reply_to(message, "⚠️ Не удалось определить получателя.", parse_mode='Markdown')

@bot.message_handler(func=lambda message: message.text and message.text.startswith('http'))
def handle_link(message):
    chat_id = message.chat.id
    url = message.text.strip()
    
    if 'youtube.com' in url or 'youtu.be' in url:
        user_urls[chat_id] = url 
        markup = InlineKeyboardMarkup(row_width=1)
        markup.add(
            InlineKeyboardButton("🌟 Максимальное (до 4K)", callback_data="q_max"),
            InlineKeyboardButton("🎥 Среднее (1080p)", callback_data="q_1080"),
            InlineKeyboardButton("📱 Низкое (480p)", callback_data="q_480"),
            InlineKeyboardButton("🎵 Только Аудио (MP3)", callback_data="q_audio")
        )
        bot.reply_to(message, "⚙️ *Это YouTube! Выберите формат:*", reply_markup=markup, parse_mode='Markdown')
    else:
        status_msg = bot.reply_to(message, "🔄 *Скачиваю в максимальном качестве...*", parse_mode='Markdown')
        download_via_cobalt(chat_id, url, "max", False, status_msg.message_id, message.message_id)

@bot.callback_query_handler(func=lambda call: call.data.startswith('q_'))
def handle_format_selection(call):
    chat_id = call.message.chat.id
    url = user_urls.get(chat_id)
    
    if not url:
        bot.answer_callback_query(call.id, "❌ Ссылка устарела, отправьте её заново.", show_alert=True)
        return
        
    bot.answer_callback_query(call.id)
    bot.edit_message_text("🔄 *Скачиваю и обрабатываю...*", chat_id=chat_id, message_id=call.message.message_id, parse_mode='Markdown')
    
    quality = "max"
    is_audio = False
    
    if call.data == 'q_max':
        quality = "max"
    elif call.data == 'q_1080':
        quality = "1080"
    elif call.data == 'q_480':
        quality = "480"
    elif call.data == 'q_audio':
        is_audio = True

    download_via_cobalt(chat_id, url, quality, is_audio, call.message.message_id, call.message.message_id)

def download_via_cobalt(chat_id, url, quality, is_audio, status_msg_id, reply_to_id):
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json"
    }
    
    payload = {
        "url": url,
        "vQuality": quality,
        "isAudioOnly": is_audio
    }
    
    try:
        response = requests.post(COBALT_API, json=payload, headers=headers, timeout=20)
        data = response.json()
        
        file_url = None
        if data.get("status") in ["redirect", "stream", "tunnel"]:
            file_url = data.get("url")
        elif data.get("status") == "picker":
            picker = data.get("picker", [])
            if picker:
                file_url = picker[0].get("url")
                
        if not file_url:
            raise Exception(f"Не удалось получить файл. Ответ: {data.get('text', 'Ошибка API')}")
            
        bot.edit_message_text("📤 *Отправляю медиа в Telegram...*", chat_id=chat_id, message_id=status_msg_id, parse_mode='Markdown')
        
        file_req = requests.get(file_url, stream=True, timeout=60)
        ext = "mp3" if is_audio else "mp4"
        temp_filename = f"temp_{chat_id}_{status_msg_id}.{ext}"
        
        with open(temp_filename, 'wb') as f:
            for chunk in file_req.iter_content(chunk_size=8192):
                f.write(chunk)
                
        file_size_mb = os.path.getsize(temp_filename) / (1024 * 1024)
        
        if file_size_mb > 50:
            bot.edit_message_text(
                f"⚠️ *Файл слишком большой ({file_size_mb:.1f} МБ).*\nTelegram разрешает отправлять ботам файлы до 50 МБ.",
                chat_id=chat_id,
                message_id=status_msg_id,
                parse_mode='Markdown'
            )
        else:
            with open(temp_filename, 'rb') as f_obj:
                if is_audio:
                    bot.send_audio(chat_id, f_obj, caption="🎵 *Ваш трек!*" + CAPTION_FOOTER, reply_to_message_id=reply_to_id)
                else:
                    bot.send_video(chat_id, f_obj, caption="🎥 *Ваше медиа!*" + CAPTION_FOOTER, reply_to_message_id=reply_to_id)
            
            bot.delete_message(chat_id, status_msg_id)
            
        if os.path.exists(temp_filename):
            os.remove(temp_filename)

    except Exception as e:
        print(f"Ошибка: {e}")
        bot.edit_message_text(
            f"❌ *Ошибка скачивания.* Возможно, ссылка некорректная или приватная.\n{CAPTION_FOOTER.strip()}",
            chat_id=chat_id,
            message_id=status_msg_id,
            parse_mode='Markdown'
        )

if __name__ == "__main__":
    bot.remove_webhook()
    print("🚀 Бот на Cobalt API запущен!")
    
    while True:
        try:
            bot.infinity_polling(skip_pending=True, timeout=60, long_polling_timeout=30)
        except Exception as e:
            print(f"Сбой: {e}, переподключение...")
            time.sleep(3)
            
