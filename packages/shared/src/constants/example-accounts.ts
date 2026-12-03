export type ExampleAccountRole =
  | 'super_admin'
  | 'support'
  | 'owner'
  | 'manager'
  | 'doctor'
  | 'receptionist'
  | 'nurse'
  | 'patient';

export interface ExampleTestAccount {
  role: ExampleAccountRole;
  scope: 'platform' | 'clinic' | 'patient';
  portal: 'admin' | 'web' | 'patient';
  email: string;
  phone: string;
  displayName: string;
  displayNameAr: string;
  loginPath: string;
  landingPath: string;
  descriptionEn: string;
  descriptionAr: string;
}

export interface PlaceholderClinicDoctor {
  id: string;
  name: string;
  nameAr: string;
  specialtyName: string;
  specialtyNameAr: string;
  licenseNumber: string;
  bio: string;
  yearsExperience: number;
  languages: string[];
  color: string;
  linkedUserEmail?: string;
}

export interface PlaceholderClinicService {
  id: string;
  name: string;
  nameAr: string;
  description: string;
  durationMinutes: number;
  price: number;
  color: string;
}

export const PLACEHOLDER_ORGANIZATION = {
  id: '10000000-0000-4000-8000-000000000001',
  name: 'Cedars Care Healthcare Group',
  slug: 'cedars-care-group',
  email: 'info@cedarscare-demo.lb',
  phone: '+961 1 350 420',
  country: 'Lebanon',
} as const;

export const PLACEHOLDER_CLINIC = {
  id: '20000000-0000-4000-8000-000000000001',
  organizationId: PLACEHOLDER_ORGANIZATION.id,
  name: 'Cedars Care Clinic',
  nameAr: 'مركز الأرز الطبي',
  slug: 'cedars-care-beirut',
  email: 'info@cedarscare-demo.lb',
  phone: '+961 1 350 420',
  whatsappPhone: '+961 3 350 420',
  country: 'Lebanon',
  governorate: 'beirut',
  area: 'Hamra',
  city: 'Hamra',
  address: 'Hamra Street, Building 42, Beirut, Lebanon',
  timezone: 'Asia/Beirut',
  currency: 'USD',
  language: 'ar',
  mapLat: 33.8966,
  mapLng: 35.4823,
  languages: ['ar', 'en', 'fr'],
  about:
    'Verified multidisciplinary Lebanese medical center in Hamra, Beirut offering cardiology, dermatology, dentistry, and general medicine with bilingual care and instant online booking.',
  slotIntervalMinutes: 15,
  cancellationWindowMinutes: 120,
  planSlug: 'professional',
  doctors: [
    {
      id: '30000000-0000-4000-8000-000000000001',
      name: 'Dr. Karim Haddad',
      nameAr: 'د. كريم حداد',
      specialtyName: 'Cardiology',
      specialtyNameAr: 'قلب',
      licenseNumber: 'LB-MED-4012',
      bio: 'Consultant cardiologist with 12 years of clinical experience in preventive cardiology and ECG diagnostics.',
      yearsExperience: 12,
      languages: ['ar', 'en', 'fr'],
      color: '#0E7A8B',
      linkedUserEmail: 'doctor@cos-demo.lb',
    },
    {
      id: '30000000-0000-4000-8000-000000000002',
      name: 'Dr. Maya Khoury',
      nameAr: 'د. مايا خوري',
      specialtyName: 'General Practice',
      specialtyNameAr: 'طب عام',
      licenseNumber: 'LB-MED-5189',
      bio: 'Family medicine specialist focused on primary care, preventive checkups, and chronic care coordination.',
      yearsExperience: 9,
      languages: ['ar', 'en'],
      color: '#2563EB',
    },
  ] satisfies PlaceholderClinicDoctor[],
  services: [
    {
      id: '40000000-0000-4000-8000-000000000001',
      name: 'Cardiology Consultation',
      nameAr: 'استشارة قلبية',
      description: 'Comprehensive cardiovascular examination, blood pressure check, and treatment plan.',
      durationMinutes: 30,
      price: 60,
      color: '#0E7A8B',
    },
    {
      id: '40000000-0000-4000-8000-000000000002',
      name: 'General Medical Checkup',
      nameAr: 'فحص طبي عام',
      description: 'Full primary care evaluation and vital signs review.',
      durationMinutes: 30,
      price: 40,
      color: '#10B981',
    },
    {
      id: '40000000-0000-4000-8000-000000000003',
      name: 'Follow-up Visit',
      nameAr: 'زيارة متابعة',
      description: 'Post-consultation review of lab results and medication response.',
      durationMinutes: 20,
      price: 30,
      color: '#6366F1',
    },
    {
      id: '40000000-0000-4000-8000-000000000004',
      name: 'ECG & Cardiac Screening',
      nameAr: 'تخطيط وفحص القلب',
      description: '12-lead ECG screening with immediate physician review.',
      durationMinutes: 45,
      price: 75,
      color: '#F59E0B',
    },
  ] satisfies PlaceholderClinicService[],
} as const;

export const EXAMPLE_TEST_ACCOUNTS: readonly ExampleTestAccount[] = [
  {
    role: 'super_admin',
    scope: 'platform',
    portal: 'admin',
    email: 'superadmin@cos-demo.lb',
    phone: '+961 70 100 001',
    displayName: 'Tariq Mansour',
    displayNameAr: 'طارق منصور',
    loginPath: '/login',
    landingPath: '/',
    descriptionEn: 'Full platform SaaS administration, clinic approvals, plans, and PWA settings',
    descriptionAr: 'إدارة المنصة بالكامل، اعتماد العيادات، الخطط وإعدادات التطبيق',
  },
  {
    role: 'support',
    scope: 'platform',
    portal: 'admin',
    email: 'support@cos-demo.lb',
    phone: '+961 70 100 002',
    displayName: 'Lina Darwish',
    displayNameAr: 'لينا درويش',
    loginPath: '/login',
    landingPath: '/',
    descriptionEn: 'Platform support queue & consent-scoped diagnostic access requests',
    descriptionAr: 'تذاكر الدعم الفني وطلبات الوصول المؤقت بموافقة العيادة',
  },
  {
    role: 'owner',
    scope: 'clinic',
    portal: 'web',
    email: 'owner@cos-demo.lb',
    phone: '+961 70 100 003',
    displayName: 'Nadia Karam',
    displayNameAr: 'نادية كرم',
    loginPath: '/login',
    landingPath: '/dashboard',
    descriptionEn: 'Clinic owner with full settings, billing, staff, and analytics access',
    descriptionAr: 'مالكة العيادة مع صلاحيات الإعدادات والاشتراك والطاقم والتقارير',
  },
  {
    role: 'manager',
    scope: 'clinic',
    portal: 'web',
    email: 'manager@cos-demo.lb',
    phone: '+961 70 100 004',
    displayName: 'Rami Farah',
    displayNameAr: 'رامي فرح',
    loginPath: '/login',
    landingPath: '/dashboard',
    descriptionEn: 'Clinic operations manager for doctors, schedules, patients, and reports',
    descriptionAr: 'مدير العمليات لإدارة الأطباء والجداول والمرضى والتقارير',
  },
  {
    role: 'doctor',
    scope: 'clinic',
    portal: 'web',
    email: 'doctor@cos-demo.lb',
    phone: '+961 70 100 005',
    displayName: 'Dr. Karim Haddad',
    displayNameAr: 'د. كريم حداد',
    loginPath: '/login',
    landingPath: '/doctor',
    descriptionEn: 'Attending physician workspace for daily consultations and patient records',
    descriptionAr: 'مساحة الطبيب لمتابعة الكشوفات اليومية وسجلات المرضى',
  },
  {
    role: 'receptionist',
    scope: 'clinic',
    portal: 'web',
    email: 'reception@cos-demo.lb',
    phone: '+961 70 100 006',
    displayName: 'Sara Chahine',
    displayNameAr: 'سارة شاهين',
    loginPath: '/login',
    landingPath: '/reception',
    descriptionEn: 'Front desk reception desk, live queue, and QR appointment check-in',
    descriptionAr: 'مكتب الاستقبال والطابور المباشر ومسح رمز QR للحضور',
  },
  {
    role: 'nurse',
    scope: 'clinic',
    portal: 'web',
    email: 'nurse@cos-demo.lb',
    phone: '+961 70 100 007',
    displayName: 'Jana Nassar',
    displayNameAr: 'جنى نصار',
    loginPath: '/login',
    landingPath: '/doctor',
    descriptionEn: 'Clinical nursing support with triage notes and schedule view',
    descriptionAr: 'الدعم التمريضي ومتابعة التقييم الأولي وجدول المواعيد',
  },
  {
    role: 'patient',
    scope: 'patient',
    portal: 'patient',
    email: 'patient@cos-demo.lb',
    phone: '+961 71 200 101',
    displayName: 'Zeina Moussa',
    displayNameAr: 'زينة موسى',
    loginPath: '/patient/login',
    landingPath: '/patient/dashboard',
    descriptionEn: 'Patient portal with upcoming QR booking, history, documents, and AI triage',
    descriptionAr: 'بوابة المريض للمواعيد ورمز QR والسجل الطبي والفرز الذكي',
  },
] as const;

export const PLACEHOLDER_PATIENTS = {
  primary: {
    id: '50000000-0000-4000-8000-000000000001',
    firstName: 'Zeina',
    lastName: 'Moussa',
    name: 'Zeina Moussa',
    email: 'patient@cos-demo.lb',
    phone: '+961 71 200 101',
    gender: 'female',
    dateOfBirth: '1992-05-14',
    bloodType: 'O+',
    allergies: ['Penicillin'],
    chronicConditions: ['Mild Asthma'],
    emergencyContactName: 'Samir Moussa',
    emergencyContactPhone: '+961 3 200 102',
    insuranceProvider: 'Bankers Assurance Lebanon',
    insuranceNumber: 'BAL-994120',
  },
  secondary: {
    id: '50000000-0000-4000-8000-000000000002',
    firstName: 'Walid',
    lastName: 'Abi Khalil',
    name: 'Walid Abi Khalil',
    email: 'walid.sample@cedarscare-demo.lb',
    phone: '+961 76 300 202',
    gender: 'male',
    dateOfBirth: '1986-11-03',
  },
} as const;

export const PLACEHOLDER_APPOINTMENTS = {
  upcomingConfirmed: {
    id: '60000000-0000-4000-8000-000000000001',
    appointmentNumber: 'APT-DEMO-2026-0001',
    confirmationToken: 'cedars-demo-qr-confirm-2026',
    status: 'confirmed',
  },
  completedPast: {
    id: '60000000-0000-4000-8000-000000000002',
    appointmentNumber: 'APT-DEMO-2026-0002',
    confirmationToken: 'cedars-demo-qr-past-2026',
    status: 'completed',
  },
} as const;
