# Agent Live Schedule

ดึงตารางไลฟ์จากรูป **Live Schedule** บน X → AI แปลงเป็น JSON → ลงปฏิทิน `/live` อัตโนมัติ (reuse `/api/live/manual`)  
เก็บประวัติรูป + สถานะว่า Agent ใช้ไปแล้วหรือยัง เพื่อดูย้อนหลังได้

## สถานะงาน

| ขั้น | สถานะ |
|------|--------|
| Prompt + master roster (`buildLiveAgentPrompt`) | ✅ |
| ตาราง `mild_r.x_live_schedules` | ✅ |
| Upsert จาก X sync / backfill / reprocess | ✅ |
| Backfill script จาก `x_posts` | ✅ |
| Agent Google AI Studio (`GEMINI_API_KEY`) + auto manual API | ✅ |
| ข้ามวันที่มีในปฏิทินแล้ว | ✅ |
| API cron `POST /api/live/agent/run` | ✅ |
| pg_cron setup script | ✅ `npm run cron:live-agent` |
| Agent sync log (`mild_r_sync_logs` · `agent-live-schedule`) | ✅ |
| Production: ตั้ง env + รัน `cron:live-agent` | ✅ ชี้ `https://mild-r-project.vercel.app` |

## รัน Agent (มือ)

ใช้ **Google AI Studio (`GEMINI_API_KEY`) เท่านั้น** — ไม่ใช้ Vertex (โควตาฟรี)

```bash
# dry-run: เรียก AI แต่ไม่ insert / ไม่อัปเดต status
npm run agent:live-schedule -- --dry-run --limit=1

# process จริง 1 แถว pending ล่าสุด
npm run agent:live-schedule -- --limit=1

# ระบุ tweet
npm run agent:live-schedule -- --tweet-id=YOUR_TWEET_ID
```

หรือยิง API (ต้องมี auth):

```bash
curl -X POST "$SITE/api/live/agent/run" \
  -H "Authorization: Bearer $LIVE_AGENT_CRON_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"limit":1}'
```

## Cron (อัตโนมัติ)

1. X sync ทุกชั่วโมง **:00** (search · เที่ยงคืนค้นย้อน 24 ชม.) → upsert รูป Live Schedule เป็น `pending`
2. Agent ทุกชั่วโมง **:05** (job `run-live-schedule-agent`) → กิน `pending` ทีละ 1 แถว ถ้าไม่มีจึงกินแถว `failed` ที่ถึง `next_retry_at` — ไม่มีงานจะไม่เขียน log

### Retry + แจ้งเตือน

- Fail แต่ละครั้ง: `attempt_count` +1, `next_retry_at` = +30 นาที → +1 ชม. → +2 ชม. → +3 ชม. (agent รันทุก :05 จึงได้ลองจริงในรอบถัดไปหลังถึงเวลา)
- ครบ **6 ครั้ง** (`MAX_AGENT_ATTEMPTS`) → `next_retry_at = null` หยุดลองอัตโนมัติ ต้อง reprocess เอง (`--tweet-id=`)
- Error ถาวร (`Missing image_url`) → `next_retry_at = null` ไม่ลองซ้ำ
- Discord (`DISCORD_WEBHOOK_URL` บน Vercel): ❌ ทุกครั้งที่ fail (ลิงก์โพสต์ · error · เวลาลองใหม่ หรือแจ้งว่าครบ 6 ครั้งแล้ว) และ ✅ ตอนกลับมาผ่าน
- ข้อความ error ถูกลบ API key ออกก่อนเก็บ (ตาราง / log อ่านได้แบบ public)

```bash
# ต้องชี้ LIVE_AGENT_API_BASE เป็นโดเมน production (ห้าม localhost)
npm run cron:live-agent
```

Production env ที่ต้องมีบน Next host:

| ตัวแปร | ความหมาย |
|--------|----------|
| `GEMINI_API_KEY` | API key จาก [Google AI Studio](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | optional, default `gemini-flash-lite-latest` |
| `LIVE_AGENT_CRON_SECRET` | Bearer สำหรับ cron และ header `x-live-agent-secret` ที่ agent ส่งไป `/api/live/manual` (ถ้าไม่ตั้งจะ fallback เป็น service role — ไม่แนะนำบน production) |
| `DISCORD_WEBHOOK_URL` | แจ้งเตือน fail / กลับมาผ่าน (ตัวเดียวกับ Supabase secrets) |
| `LIVE_AGENT_API_BASE` / `NEXT_PUBLIC_SITE_URL` | URL สาธารณะของเว็บ |
| `SUPABASE_SERVICE_ROLE_KEY` | อ่าน/เขียนตาราง |

## ตาราง World End (ข้อมูลชั่วคราว)

ใช้เติม `/live` ระหว่างที่ตารางเดี่ยวของ Mild-R ยังไม่โพสต์ · ลำดับความน่าเชื่อถือ: **World End < ตารางเดี่ยว < ไลฟ์จริงบน YouTube**

1. ทุกรอบของ agent (`:05`) ดูโพสต์ตาราง World End ใน `mild_r.lumina_x_posts` ที่สัปดาห์ยังไม่จบ → เพิ่มแถว `x_live_schedules` ที่ `source = 'world_end'`
2. ตัดรูปเหลือหัวตาราง + **แถวที่ 4 (แถวของ Mild-R)** ก่อนส่ง Gemini จึงอ่านไลฟ์ของคนอื่นไม่ได้ · ถ้าสัดส่วนรูปหรือสีชมพูของแถวเปลี่ยน หรือวันแรกบนรูปไม่ตรงสัปดาห์ → `failed` + แจ้งช่องงาน ไม่ลงเว็บ
3. บันทึกเป็น preview ที่มี `metadata.provisional = "world_end"` · ข้ามวันที่มีไลฟ์อยู่แล้ว
4. ตารางเดี่ยวอ่านสำเร็จ → แทนที่ทั้งสัปดาห์ รวมวันที่ตารางเดี่ยวไม่มีไลฟ์ · ตารางเดี่ยวมาก่อน → แถว World End เป็น `skipped`
5. ไลฟ์จริงวันเดียวกัน → ลบรายการชั่วคราว (ช่อง Mild-R ทุกเวลา · ช่องอื่นห่างไม่เกิน 3 ชม.)

- รูป World End ไม่ขึ้นการ์ด "ภาพตารางไลฟ์" และไม่ส่ง Discord เพิ่ม
- ตรวจการอ่านโดยไม่เขียนข้อมูล: `npm run check:world-end`
- ต้องรัน `npm run db:migrate:x-live-source -- --yes` **ก่อน** deploy
- ถ้า Lumina เปลี่ยนแบบรูป แก้ค่าคงที่ด้านบนของ `src/lib/world-end-schedule.ts`

## ชื่อไลฟ์บนช่องคนอื่น ("ไปช่อง X")

ตารางของ Mild-R บอกแค่ "ไปช่อง X" · ชื่อจริงอยู่ในตารางรวมของ gen เจ้าบ้าน (World End, Mutelu, First Myth, Muse) ซึ่งทุกคนอยู่แถวเดิมทุกสัปดาห์

1. รอบ `:05` ที่ไม่มีตารางให้อ่าน → หา preview ที่ยังไม่ถึงเวลา ไม่ใช่ช่องตัวเอง และชื่อขึ้นต้นด้วย "ไปช่อง"
2. ตัดรูปเหลือวันที่บนหัวตาราง + **ช่องของเจ้าบ้านในวันนั้นช่องเดียว** แล้วให้ Gemini อ่าน (ไม่เกิน 2 ช่องต่อรอบ)
3. สัปดาห์ตรง และเวลาห่างไม่เกิน 30 นาที → เปลี่ยน `title` (ชื่อเดิมเก็บใน `metadata.poster_title`) · ไม่ตรงหรืออ่านไม่ได้ → คงชื่อเดิม ลองไม่เกิน 3 ครั้งต่อรูป
4. ไลฟ์จริงบน YouTube มา → แทนที่ทั้งรายการเหมือนเดิม

### Collab บนช่อง Mild-R

ตารางของ Mild-R วาดแค่หน้าแขกรับเชิญ ไม่มีชื่อ · แต่ตารางของแขกเขียนว่า "ไปช่อง MildR"

1. รอบ `:05` เดียวกัน → หา preview บนช่องตัวเองที่ยังเป็น solo (ไม่รวม MEMBER) แล้วอ่านช่องวันนั้นของทุกคนในทุก gen (1 ภาพต่อไลฟ์)
2. มีคนไป Mild-R และเวลาห่างไม่เกิน 30 นาที → `is_collab = true` และเก็บชื่อใน `metadata.guests`
3. ตรวจซ้ำเมื่อมีตาราง gen อื่นโพสต์เพิ่ม หรือตารางเดี่ยวมาแทนแถวเดิม · แขกนอก 4 gen นี้ระบบยังไม่รู้

- ตรวจโดยไม่เขียนข้อมูล: `npm run check:host-titles` หรือ `-- --host=Eveshaiah` (อ่านทั้งสัปดาห์ของคนนั้น)
- ถ้า Lumina เปลี่ยนแบบรูปหรือสลับแถว แก้ `POSTER_LAYOUTS` ใน `src/lib/host-live-titles.ts`

## แหล่งรูป

1. X sync → `x_posts` + cache รูป  
2. `ensureXLiveScheduleRow` → `x_live_schedules` (`pending`)  
3. Agent อ่าน `image_url` → prompt + AI Studio Gemini → JSON  
4. ข้ามวันที่มีใน `live_streams` อยู่แล้ว (Asia/Bangkok) → ใส่เฉพาะวันที่ยังว่าง  
5. `POST /api/live/manual` → `status=imported` (หรือ `skipped` ถ้าครบทุกวันแล้ว), `agent_processed_at`

Agent เลือก `status=pending` เรียง `posted_at` ใหม่สุดก่อน แล้วตามด้วย `failed` ที่ถึง `next_retry_at` — ของเก่าที่ปิดแล้วควรเป็น `skipped` / `imported` เพื่อไม่กินโควตา

บน `/live` รูป Live Schedule ผูกกับสัปดาห์ผ่านคอลัมน์ `schedule_week_start` (วันโพสต์ Bangkok; **เสาร์ +1** แล้วหานาทีอาทิตย์ของสัปดาห์)

## ไฟล์หลัก

| ไฟล์ | บทบาท |
|------|--------|
| `src/lib/live-agent-prompt.ts` | สร้าง prompt + roster |
| `src/lib/live-schedule-agent.ts` | Gemini + day-dedupe + manual + mark status |
| `src/app/api/live/agent/run/route.ts` | HTTP entry สำหรับ cron |
| `src/lib/x-live-schedules.ts` | ensure แถวตาราง |
| `src/lib/world-end-schedule.ts` | ตาราง World End: ตัดแถว Mild-R + ข้อมูลชั่วคราว |
| `src/lib/host-live-titles.ts` | ชื่อไลฟ์บนช่องคนอื่น + แขกบนช่อง Mild-R จากตารางรวมของ gen อื่น |
| `scripts/run-live-schedule-agent.ts` | CLI |
| `scripts/setup-live-agent-cron.ts` | ตั้ง pg_cron |
| `supabase/migrations/20260919180000_x_live_schedules.sql` | Schema |

## ตาราง `mild_r.x_live_schedules`

`tweet_id`, `image_url`, `image_source_url`, `posted_at`, `schedule_week_start`, `added_at`, `agent_processed_at`, `status`, `parsed_json`, `error_message`, …
