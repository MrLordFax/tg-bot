import os
import re
import time
import threading
import subprocess
import telebot
from telebot.types import InlineKeyboardMarkup, InlineKeyboardButton
from http.server import HTTPServer, BaseHTTPRequestHandler

TOKEN = "7102965557:AAEa-7M_FpCAaj8BCWlupaYmI4VCJcSmdMY"
OWNER_ID = 6281986624

bot = telebot.TeleBot(TOKEN)
user_urls = {}
feedback_map = {}
CAPTION_FOOTER = "\n\n🆘 Если есть проблемы, пишите владельцу: @Mrfaxxx"

# --- ЗАГЛУШКА ДЛЯ RENDER (открытие порта) ---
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

threading.Thread(target=run_web_server, daemon=True).start()
# ---------------------------------------------

@bot.message_handler(commands=['start', 'help'])
def send_welcome(message):
    text = (
        "👋 *Добро пожаловать!*\n\n"
        "Я бот для скачивания видео и аудио из YouTube, TikTok, Instagram и др.\n"
        "👑 Владелец: @Mrfaxxx\n\n"
        "Отправь мне ссылку на видео!"
    )
    bot.reply_to(message, text, parse_mode='Markdown')

@bot.message_handler(commands=['feedback', 'support'])
def handle_feedback(message):
    user_text = message.text.replace('/feedback', '').replace('/support', '').strip()
    if not user_text:
        bot.reply_to(message, "✍️ Напишите ваш вопрос после команды.", parse_mode='Markdown')
        return
        
    user_name = message.from_user.first_name
    user_id = message.from_user.id
    username = f" (@{message.from_user.username})" if message.from_user.username else ""
    
    feedback_msg = (
        f"📩 *Новое сообщение!*\n\n"
        f"От: [{user_name}](tg://user?id={user_id}){username} (ID: `{user_id}`)\n"
        f"Текст: {user_text}\n\n"
        f"💡 *Сделайте Reply (Ответить) на это сообщение для ответа.*"
    )
    
    try:
        sent_msg = bot.send_message(OWNER_ID, feedback_msg, parse_mode='Markdown')
        feedback_map[sent_msg.message_id] = user_id
    except Exception as e:
        print(f"Ошибка: {e}")
            
    bot.reply_to(message, "✅ *Сообщение отправлено владельцу!*", parse_mode='Markdown')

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
            bot.send_message(target_user_id, f"💬 *Ответ от владельца (@Mrfaxxx):*\n\n{message.text}", parse_mode='Markdown')
            bot.reply_to(message, "✅ *Ответ отправлен!*", parse_mode='Markdown')
        except Exception as e:
            bot.reply_to(message, f"❌ Ошибка: {e}", parse_mode='Markdown')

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
        bot.reply_to(message, "⚙️ *Выберите формат для YouTube:*", reply_markup=markup, parse_mode='Markdown')
    else:
        status_msg = bot.reply_to(message, "🔄 *Скачиваю видео...*", parse_mode='Markdown')
        download_media(chat_id, url, "bv*+ba/b", False, status_msg.message_id, message.message_id)

@bot.callback_query_handler(func=lambda call: call.data.startswith('q_'))
def handle_format_selection(call):
    chat_id = call.message.chat.id
    url = user_urls.get(chat_id)
    
    if not url:
        bot.answer_callback_query(call.id, "❌ Ссылка устарела, отправьте заново.", show_alert=True)
        return
        
    bot.answer_callback_query(call.id)
    bot.edit_message_text("🔄 *Скачиваю выбранный формат...*", chat_id=chat_id, message_id=call.message.message_id, parse_mode='Markdown')
    
    format_opt = "bv*+ba/b"
    is_audio = False
    
    if call.data == 'q_max':
        format_opt = "bv*+ba/b"
    elif call.data == 'q_1080':
        format_opt = "bestvideo[height<=1080]+bestaudio/best[height<=1080]"
    elif call.data == 'q_480':
        format_opt = "bestvideo[height<=480]+bestaudio/best[height<=480]"
    elif call.data == 'q_audio':
        is_audio = True

    download_media(chat_id, url, format_opt, is_audio, call.message.message_id, call.message.message_id)

def download_media(chat_id, url, format_opt, is_audio, status_msg_id, reply_to_id):
    output_template = f"downloads/{chat_id}_%(id)s.%(ext)s"
    os.makedirs("downloads", exist_ok=True)
    
    # Базовые аргументы yt-dlp
    cmd = ["yt-dlp", "--no-warnings", "-o", output_template]
    
    if is_audio:
        cmd.extend(["-x", "--audio-format", "mp3"])
    else:
        cmd.extend(["-f", format_opt, "--merge-output-format", "mp4"])
        
    cmd.append(url)
    
    try:
        process = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        
        if process.returncode != 0:
            raise Exception(process.stderr[:300])
            
        # Ищем скачанный файл
        downloaded_files = [os.path.join("downloads", f) for f in os.listdir("downloads") if f.startswith(str(chat_id))]
        if not downloaded_files:
            raise Exception("Файл не найден после скачивания.")
            
        file_path = max(downloaded_files, key=os.path.getctime)
        file_size_mb = os.path.getsize(file_path) / (1024 * 1024)
        
        bot.edit_message_text("📤 *Отправляю в Telegram...*", chat_id=chat_id, message_id=status_msg_id, parse_mode='Markdown')
        
        if file_size_mb > 50:
            bot.edit_message_text(f"⚠️ *Файл слишком большой ({file_size_mb:.1f} МБ). Лимит Telegram — 50 МБ.*", chat_id=chat_id, message_id=status_msg_id, parse_mode='Markdown')
        else:
            with open(file_path, 'rb') as f:
                if is_audio:
                    bot.send_audio(chat_id, f, caption="🎵 *Готово!*" + CAPTION_FOOTER, reply_to_message_id=reply_to_id)
                else:
                    bot.send_video(chat_id, f, caption="🎥 *Готово!*" + CAPTION_FOOTER, reply_to_message_id=reply_to_id)
            bot.delete_message(chat_id, status_msg_id)
            
        # Удаляем файл
        if os.path.exists(file_path):
            os.remove(file_path)

    except Exception as e:
        print(f"Ошибка yt-dlp: {e}")
        bot.edit_message_text(
            f"❌ *Ошибка скачивания.* Возможно, ссылка приватная или заблокирована.\n{CAPTION_FOOTER.strip()}",
            chat_id=chat_id,
            message_id=status_msg_id,
            parse_mode='Markdown'
        )

if __name__ == "__main__":
    bot.remove_webhook()
    print("🚀 Бот на yt-dlp запущен!")
    while True:
        try:
            bot.infinity_polling(skip_pending=True, timeout=60, long_polling_timeout=30)
        except Exception as e:
            print(f"Сбой: {e}")
            time.sleep(3)
            
