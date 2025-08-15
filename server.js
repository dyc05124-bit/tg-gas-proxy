// Node 18+ (fetch 내장)
const express = require('express');

const TOKEN        = process.env.TELEGRAM_TOKEN;   // 텔레그램 봇 토큰
const GAS_ENDPOINT = process.env.GAS_ENDPOINT;     // GAS 웹앱 /exec
const SECRET       = process.env.SECRET_TOKEN || '';// (선택) 시크릿 토큰

if (!TOKEN || !GAS_ENDPOINT) {
  console.error('TELEGRAM_TOKEN or GAS_ENDPOINT is missing');
  process.exit(1);
}

const API = `https://api.telegram.org/bot${TOKEN}`;
const app = express();
app.use(express.json({ limit: '1mb' }));

// 중복 업데이트 간단 캐시(5분)
const seen = new Set();
setInterval(() => seen.clear(), 5 * 60 * 1000);

app.get('/', (req, res) => res.status(200).send('ok'));

app.post('/webhook', async (req, res) => {
  try {
    // (선택) 텔레그램 시크릿 토큰 검증
    if (SECRET) {
      const hdr = req.get('X-Telegram-Bot-Api-Secret-Token') || '';
      if (hdr !== SECRET) return res.status(401).send('unauthorized');
    }

    const upd = req.body || {};
    if (upd.update_id && seen.has(upd.update_id)) return res.status(200).send('OK');
    if (upd.update_id) seen.add(upd.update_id);

    // 자주 쓰는 명령 즉시 회신(/start, /ping, /whoami)
    if (upd.message && upd.message.text) {
      const chat_id = upd.message.chat.id;
      const text = (upd.message.text || '').trim();
      const m = text.match(/^\/([a-zA-Z_]+)(?:@[\w_]+)?/);
      const cmd = m ? m[1].toLowerCase() : null;

      if (cmd === 'start') {
        await fetch(`${API}/sendMessage`, { method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ chat_id, text:'안녕하세요! /ping /whoami /setadmin /getadmin /new /schedule\n관리자: /addnoti /delnoti /listnoti' })
        });
      } else if (cmd === 'ping') {
        await fetch(`${API}/sendMessage`, { method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ chat_id, text:'🏓 pong' })
        });
      } else if (cmd === 'whoami') {
        const from = upd.message.from || {};
        const name = from.first_name || '';
        const uname = from.username ? '@'+from.username : '(없음)';
        await fetch(`${API}/sendMessage`, { method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ chat_id, text:`🆔 chat_id=${chat_id}\nusername=${uname}\nname=${name}` })
        });
      }
    }

    // 핵심: GAS로 포워딩(프록시 플래그 포함)
    fetch(GAS_ENDPOINT, {
      method:'POST',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ proxied:true, ...upd })
    }).catch(()=>{});

    return res.status(200).send('OK');
  } catch (e) {
    console.error(e);
    return res.status(200).send('OK'); // 재전송 방지
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log('listening on ' + port));
