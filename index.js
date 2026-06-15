const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, delay } = require('@whiskeysockets/baileys');
const { Telegraf } = require('telegraf');
const pino = require('pino');
const { Boom } = require('@hapi/boom');
const express = require('express'); // Render ke liye zaroori hai
const fs = require('fs');

// --- EXPRESS SERVER FOR RENDER ---
const app = express();
const PORT = process.env.PORT || 3000;

// Render jab is port par ping karega toh server active rahega
app.get('/', (req, res) => {
    res.send('THE SMART VIDEO Bridge Server is Running Status: 200 OK');
});

app.listen(PORT, () => {
    console.log(`Web server listening on port ${PORT}`);
});

// --- TELEGRAM CONFIG ---
const TELEGRAM_BOT_TOKEN = '8420771240:AAHLvza12RevEcuX19zdTa99huOkH7wO4XE';
const tgBot = new Telegraf(TELEGRAM_BOT_TOKEN);

let sock = null; 

// --- VIDEO DATABASE ---
const videoData = {
    'FATIMA JATAOI': 'https://n.f-a-k.workers.dev/fatima-jatoi-tiktoke.mp4',
    'SAMIYA HIJAB 1': 'https://n.f-a-k.workers.dev/samiya-hijab-tiktoke.mp4',
    'SAMIYA HIJAB 2': 'https://n.f-a-k.workers.dev/samiya-hijab-nude.mp4',
    'SANORITA': 'https://n.f-a-k.workers.dev/tiktoker-sanorita-se.mp4',
    'IMSHA': 'https://darkero.com/imsha-rehman-gawk-gawk-bheenchooood/',
    'NADEEM NANI': 'https://n.f-a-k.workers.dev/tiktoker-nadeem-nani.mp4',
    'JANNAT MIRZA': 'https://n.f-a-k.workers.dev/jannat-mirza.mp4',
    'UMAIR MAIRE': 'https://darkero.com/umairi-wali-leaked-video/',
    'MAYA G': 'https://darkero.com/maya-g-tiktoker/',
    'AROOB JATAOI': 'https://darkero.com/ducky-wife-aroob-jatoi-nude-video/',
    'SILENT GIRL SIALKOT': 'https://n.f-a-k.workers.dev/bawa-g-sialkot-nude.mp4',
    'MAAN DOGAR': 'https://darkero.com/maan-dogar-leaked-video/',
    'RAJAB BUTT': 'https://darkero.com/rajab-butt-snapchat-video/',
    'ALINA AMIR': 'https://n.f-a-k.workers.dev/tiktoker-alina-amir-.mp4'
};

const vpnNoteAndFooter = 
    "\n\n*ℹ️ Notice to Users:*\n" +
    "If the video link fails to open or stream properly, please connect to a *VPN* on your device and refresh the page.\n\n" +
    "*⚡ DESIGNED BY TEAM RAZA*";

// --- TELEGRAM COMMANDS ---
tgBot.start((ctx) => {
    ctx.replyWithMarkdown(
        "👋 **THE SMART VIDEO Controller (Render Node) Active!**\n\n" +
        "👉 `/pair 923XXXXXXXXX` (WhatsApp link karne ke liye)\n" +
        "👉 `/unpair` (WhatsApp disconnect karne ke liye)"
    );
});

tgBot.command('pair', async (ctx) => {
    const text = ctx.message.text.split(' ');
    if (text.length < 2) {
        return ctx.reply("❌ Error! Number sath likhein.\nExample: `/pair 923001234567`");
    }
    const phoneNumber = text[1].replace(/[^0-9]/g, ''); 
    ctx.reply(`⏳ Server se pairing code mangwaya ja raha hai...`);
    startWhatsApp(phoneNumber, ctx);
});

tgBot.command('unpair', async (ctx) => {
    ctx.reply("⏳ Session files delete ho rahi hain...");
    if (sock) { sock.logout(); sock.end(); sock = null; }
    if (fs.existsSync('auth_session_wa')) {
        fs.rmSync('auth_session_wa', { recursive: true, force: true });
        ctx.reply("✅ **WhatsApp Unpaired!** Session cleared.");
    } else {
        ctx.reply("ℹ️ Koi active session nahi mila.");
    }
});

// --- WHATSAPP ENGINE ---
async function startWhatsApp(num, tgCtx) {
    const { state, saveCreds } = await useMultiFileAuthState('auth_session_wa');
    
    sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false
    });

    sock.ev.on('creds.update', saveCreds);

    if (!sock.authState.creds.registered) {
        await delay(3000);
        try {
            let pairingCode = await sock.requestPairingCode(num);
            pairingCode = pairingCode?.match(/.{1,4}/g)?.join('-') || pairingCode;
            tgCtx.replyWithMarkdown(`🔑 **YOUR WHATSAPP PAIRING CODE:**\n\n\`${pairingCode}\``);
        } catch (err) {
            tgCtx.reply("❌ Code generate nahi ho saka.");
        }
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error instanceof Boom) ? lastDisconnect.error.output.statusCode !== DisconnectReason.loggedOut : true;
            if (shouldReconnect && sock !== null) startWhatsApp(num, tgCtx);
        } else if (connection === 'open') {
            tgCtx.reply("🎉 **WhatsApp is now live via Render!**");
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        const msg = m.messages[0];
        if (!msg.message || msg.key.fromMe) return;

        const remoteJid = msg.key.remoteJid;
        const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').trim();

        if (text.toLowerCase() === '.menu') {
            let menuMessage = 
                "*📢 THE SMART VIDEO | Premium Video Hub*\n\n" +
                "Kisi bhi video ko dekhne ke liye chat mein us ke naam se pehle dot (.) lagakar send karein (e.g. *.imsha*)\n\n" +
                "*📋 AVAILABLE DIRECTORY:*\n";

            Object.keys(videoData).forEach(name => {
                menuMessage += `▪️ .${name.toLowerCase()}\n`;
            });

            menuMessage += vpnNoteAndFooter;
            await sock.sendMessage(remoteJid, { text: menuMessage }, { quoted: msg });
        } 
        else if (text.startsWith('.')) {
            const commandName = text.substring(1).toUpperCase().trim();
            if (videoData[commandName]) {
                const responseMessage = `*🎬 ${commandName} VIDEO LINK*\n\n🔗 *Watch Link:* ${videoData[commandName]}` + vpnNoteAndFooter;
                await sock.sendMessage(remoteJid, { text: responseMessage }, { quoted: msg });
            }
        }
    });
}

tgBot.launch().then(() => console.log("🚀 Bridge active on Render Web Service."));
