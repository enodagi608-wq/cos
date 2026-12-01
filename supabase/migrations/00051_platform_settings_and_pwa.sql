-- Platform CMS settings (branding/logo, rules/privacy, managed services, help FAQs, PWA shortcuts)
BEGIN;

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  platform_name TEXT NOT NULL DEFAULT 'COS',
  short_name TEXT NOT NULL DEFAULT 'COS',
  tagline_en TEXT NOT NULL DEFAULT 'Clinic Operating System',
  tagline_ar TEXT NOT NULL DEFAULT 'نظام تشغيل العيادات',
  logo_url TEXT NOT NULL DEFAULT '/icon.svg',
  theme_color TEXT NOT NULL DEFAULT '#0E7A8B',
  background_color TEXT NOT NULL DEFAULT '#0F172A',
  support_email TEXT DEFAULT 'support@cos.nilelink.app',
  support_phone TEXT DEFAULT '+961 1 000 000',
  rules_en TEXT NOT NULL DEFAULT '',
  rules_ar TEXT NOT NULL DEFAULT '',
  privacy_en TEXT NOT NULL DEFAULT '',
  privacy_ar TEXT NOT NULL DEFAULT '',
  help_title_en TEXT NOT NULL DEFAULT 'Help & Support Center',
  help_title_ar TEXT NOT NULL DEFAULT 'مركز المساعدة والدعم',
  help_content_en TEXT NOT NULL DEFAULT '',
  help_content_ar TEXT NOT NULL DEFAULT '',
  help_faqs JSONB NOT NULL DEFAULT '[]'::jsonb,
  managed_services JSONB NOT NULL DEFAULT '[]'::jsonb,
  pwa_shortcuts JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_platform_settings_updated_at ON public.platform_settings;
CREATE TRIGGER trg_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.platform_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.platform_settings TO authenticated;

DROP POLICY IF EXISTS platform_settings_public_read ON public.platform_settings;
CREATE POLICY platform_settings_public_read
  ON public.platform_settings
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS platform_settings_admin_write ON public.platform_settings;
CREATE POLICY platform_settings_admin_write
  ON public.platform_settings
  FOR ALL
  TO authenticated
  USING (public.is_platform_staff())
  WITH CHECK (public.is_platform_staff());

INSERT INTO public.platform_settings (
  id,
  platform_name,
  short_name,
  tagline_en,
  tagline_ar,
  logo_url,
  theme_color,
  background_color,
  support_email,
  support_phone,
  rules_en,
  rules_ar,
  privacy_en,
  privacy_ar,
  help_title_en,
  help_title_ar,
  help_content_en,
  help_content_ar,
  help_faqs,
  managed_services,
  pwa_shortcuts
)
VALUES (
  'default',
  'COS',
  'COS',
  'Clinic Operating System',
  'نظام تشغيل العيادات',
  '/icon.svg',
  '#0E7A8B',
  '#0F172A',
  'support@cos.nilelink.app',
  '+961 1 000 000',
  E'1. Platform Usage: Clinics must maintain accurate practitioner credentials, schedules, and service details.\n2. Appointments & Check-In: Confirmations, rescheduling, and cancellations follow each clinic''s published policy.\n3. Subscription Quotas: Active clinics operate within the doctor, staff, patient, appointment, and messaging limits of their active plan.',
  E'١. استخدام المنصة: تلتزم العيادات بدقة بيانات الأطباء وجداول المواعيد والخدمات.\n٢. المواعيد وتسجيل الحضور: يخضع التأكيد وإعادة الجدولة والإلغاء لسياسة العيادة المختارة.\n٣. حدود الاشتراك: تعمل كل عيادة ضمن حدود الأطباء والموظفين والمرضى والمواعيد المحددة في خطتها.',
  E'COS isolates every clinic tenant via PostgreSQL Row-Level Security (RLS). Sensitive patient access is logged in an immutable audit trail, and patients may manage privacy preferences from the patient portal.',
  E'يعزل نظام COS بيانات كل عيادة بالكامل عبر سياسات الأمان على مستوى الصفوف (RLS)، كما يوثق الوصول للبيانات الحساسة في سجل تدقيق غير قابل للتعديل.',
  'Help & Support Center',
  'مركز المساعدة والدعم',
  'Browse operational guides, booking policies, and troubleshooting tips or open a direct clinic support ticket.',
  'تصفح إرشادات التشغيل وسياسات الحجز ونصائح الاستخدام أو افتح تذكرة دعم مباشر لعيادتك.',
  '[
    {"id":"faq-booking","question_en":"How do patients confirm and check in for an appointment?","question_ar":"كيف يؤكد المرضى مواعيدهم ويسجلون حضورهم؟","answer_en":"Patients receive a booking confirmation with an interactive QR code and WhatsApp notification. Reception scans the QR code on arrival to check them in immediately.","answer_ar":"يستلم المريض تأكيد الحجز مع رمز QR وإشعار واتساب، ويقوم الاستقبال بمسح الرمز فور الوصول لتسجيل الحضور.","active":true},
    {"id":"faq-plans","question_en":"How do subscription plan limits work?","question_ar":"كيف تعمل حدود خطط الاشتراك؟","answer_en":"Each clinic plan defines limits for doctors, staff members, patients, monthly appointments, storage, and notifications. Upgrades take effect immediately.","answer_ar":"تحدد كل خطة اشتراك عدد الأطباء والموظفين والمرضى والمواعيد الشهرية ومساحة التخزين والإشعارات، وتُطبق الترقية فوراً.","active":true},
    {"id":"faq-pwa","question_en":"Can COS be installed on phones and desktop PCs?","question_ar":"هل يمكن تثبيت التطبيق على الهاتف والكمبيوتر؟","answer_en":"Yes. COS is an installable Progressive Web App with quick home-screen shortcuts configured by the platform administrator.","answer_ar":"نعم، يعمل النظام كتطبيق ويب تقدمي قابل للتثبيت على الهاتف والكمبيوتر مع اختصارات سريعة.","active":true}
  ]'::jsonb,
  '[
    {"id":"svc-consultation","name_en":"General Consultation","name_ar":"استشارة عامة","category":"General Medicine","default_duration_minutes":30,"active":true},
    {"id":"svc-followup","name_en":"Follow-up Visit","name_ar":"زيارة متابعة","category":"General Medicine","default_duration_minutes":20,"active":true},
    {"id":"svc-dental","name_en":"Dental Checkup & Cleaning","name_ar":"فحص وتنظيف الأسنان","category":"Dentistry","default_duration_minutes":45,"active":true},
    {"id":"svc-pediatrics","name_en":"Pediatric Examination","name_ar":"فحص الأطفال","category":"Pediatrics","default_duration_minutes":30,"active":true},
    {"id":"svc-dermatology","name_en":"Dermatology Consultation","name_ar":"استشارة جلدية","category":"Dermatology","default_duration_minutes":30,"active":true},
    {"id":"svc-cardiology","name_en":"Cardiology Screening","name_ar":"فحص القلب","category":"Cardiology","default_duration_minutes":45,"active":true}
  ]'::jsonb,
  '[
    {"id":"sc-reception","name":"Reception Desk","short_name":"Reception","description":"Open live reception queue & QR check-in","url":"/reception","icon":"/pwa-192x192.png"},
    {"id":"sc-appointments","name":"Appointments","short_name":"Schedule","description":"View and manage clinic appointments","url":"/appointments","icon":"/pwa-192x192.png"},
    {"id":"sc-patients","name":"Patients","short_name":"Patients","description":"Open patient directory & medical history","url":"/patients","icon":"/pwa-192x192.png"},
    {"id":"sc-portal","name":"Patient Portal","short_name":"Portal","description":"Open patient appointments & health profile","url":"/patient/dashboard","icon":"/pwa-192x192.png"}
  ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

GRANT SELECT ON TABLE public.plans TO anon, authenticated;
GRANT SELECT ON TABLE public.plan_prices TO anon, authenticated;
GRANT SELECT ON TABLE public.plan_features TO anon, authenticated;
GRANT SELECT ON TABLE public.plan_limits TO anon, authenticated;
GRANT SELECT ON TABLE public.clinic_subscriptions TO authenticated;
GRANT SELECT ON TABLE public.clinic_usage_counters TO authenticated;

COMMIT;
