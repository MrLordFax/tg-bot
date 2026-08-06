import os
import re
import time
import telebot
from telebot.types import InlineKeyboardMarkup, InlineKeyboardButton
import yt_dlp

TOKEN = "7102965557:AAEa-7M_FpCAaj8BCWlupaYmI4VCJcSmdMY"
OWNER_ID = 6281986624

bot = telebot.TeleBot(TOKEN)
user_urls = {}
feedback_map = {}
CAPTION_FOOTER = "\n\n🆘 Если есть проблемы, пишите владельцу: @Mrfaxxx"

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
    url = message.text
    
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
        download_and_send(chat_id, url, 'bestvideo+bestaudio/best/best', False, status_msg.message_id, message.message_id)

@bot.callback_query_handler(func=lambda call: call.data.startswith('q_'))
def handle_format_selection(call):
    chat_id = call.message.chat.id
    url = user_urls.get(chat_id)
    
    if not url:
        bot.answer_callback_query(call.id, "❌ Ссылка устарела, отправьте её заново.", show_alert=True)
        return
        
    bot.answer_callback_query(call.id)
    bot.edit_message_text("🔄 *Скачиваю и обрабатываю...*", chat_id=chat_id, message_id=call.message.message_id, parse_mode='Markdown')
    
    is_audio = False
    if call.data == 'q_max':
        format_str = 'bestvideo+bestaudio/best'
    elif call.data == 'q_1080':
        format_str = 'bestvideo[height<=1080]+bestaudio/best[height<=1080]/best'
    elif call.data == 'q_480':
        format_str = 'bestvideo[height<=480]+bestaudio/best[height<=480]/best'
    elif call.data == 'q_audio':
        format_str = 'bestaudio/best'
        is_audio = True

    download_and_send(chat_id, url, format_str, is_audio, call.message.message_id, call.message.message_id)

def download_and_send(chat_id, url, format_str, is_audio, status_msg_id, reply_to_id):
    base_filename = f"temp_{chat_id}_{status_msg_id}"
    
    ydl_opts = {
        'outtmpl': f"{base_filename}.%(ext)s",
        'format': format_str,
        'quiet': True,
        'no_warnings': True,
    }
    
    if is_audio:
        ydl_opts['postprocessors'] = [{
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': '192',
        }]
    else:
        ydl_opts['merge_output_format'] = 'mp4'

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])
            
        final_file = None
        for f in os.listdir('.'):
            if f.startswith(base_filename):
                final_file = f
                break
                
        if not final_file:
            raise Exception("Файл не найден.")
            
        file_size_mb = os.path.getsize(final_file) / (1024 * 1024)
        
        if file_size_mb > 50:
            bot.edit_message_text(
                f"⚠️ *Файл слишком большой ({file_size_mb:.1f} МБ).*\nTelegram разрешает ботам отправлять файлы до 50 МБ.",
                chat_id=chat_id,
                message_id=status_msg_id,
                parse_mode='Markdown'
            )
        else:
            bot.edit_message_text(f"📤 *Отправляю файл...* ({file_size_mb:.1f} МБ)", chat_id=chat_id, message_id=status_msg_id, parse_mode='Markdown')
            
            ext = final_file.split('.')[-1].lower()
            with open(final_file, 'rb') as f_obj:
                if is_audio:
                    bot.send_audio(chat_id, f_obj, caption="🎵 *Ваш трек!*" + CAPTION_FOOTER, reply_to_message_id=reply_to_id)
                elif ext in ['jpg', 'jpeg', 'png', 'webp']:
                    bot.send_photo(chat_id, f_obj, caption="🖼 *Ваше фото в максимальном качестве!*" + CAPTION_FOOTER, reply_to_message_id=reply_to_id)
                else:
                    bot.send_video(chat_id, f_obj, caption="🎥 *Ваше видео!*" + CAPTION_FOOTER, reply_to_message_id=reply_to_id)
            
            bot.delete_message(chat_id, status_msg_id)

    except Exception as e:
        print(f"Ошибка: {e}")
        bot.edit_message_text(
            f"❌ *Ошибка скачивания.* Возможно, ссылка некорректная, приватная или недоступна.\n{CAPTION_FOOTER.strip()}",
            chat_id=chat_id,
            message_id=status_msg_id,
            parse_mode='Markdown'
        )
        
    finally:
        for f in os.listdir('.'):
            if f.startswith(base_filename):
                try:
                    os.remove(f)
                except:
                    pass

if __name__ == "__main__":
    bot.remove_webhook()
    print("🚀 Финальный бот запущен на сервере!")
    
    while True:
        try:
            bot.infinity_polling(skip_pending=True, timeout=60, long_polling_timeout=30)
        except Exception as e:
            print(f"Сбой: {e}, переподключение...")
            time.sleep(3)
          
