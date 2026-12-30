export type UserRole = 'candidate' | 'admin';
export type UserStatus = 'active' | 'suspended';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  headline?: string;
  industry?: string;
  experienceLevel?: string;
  targetRole?: string;
  phone?: string;
  bio?: string;
  photoURL?: string;
  interviewsCompleted?: number;
  averageScore?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicSettings {
  appName: string;
  tagline?: string;
  interviewerName: string;
  interviewerTitle?: string;
  interviewerAvatarUrl?: string;
  interviewerVoiceStyle?: string;
  interviewerAppearance?: 'studio' | 'minimal' | 'classic';
  whatsappNumber: string;
  whatsappDefaultMessage: string;
  appDownloadUrl?: string;
  supportedLanguages?: string[];
  defaultDurationMinutes?: number;
  defaultDifficulty?: DifficultyLevel;
  updatedAt?: unknown;
}

export interface AiSettings {
  modelName: 'gemini-helium' | 'gemini-4-neon' | 'gemini-3.5-flash-lite';
  systemInstructions: string;
  evaluationCriteria?: string[];
  maxQuestionsPerInterview: number;
  updatedAt?: unknown;
  updatedBy?: string;
}

export type PlanTier = 'free' | 'pro' | 'premium';
export type BillingCycle = 'monthly' | 'yearly';

export interface PricingPlan {
  id: PlanTier;
  name: string;
  tagline: string;
  monthlyPrice: number;
  yearlyPrice: number;
  monthlyInterviewLimit: number; // 0 = fair-use unlimited
  features: string[];
  highlighted?: boolean;
}

export interface PricingSettings {
  currency: string;
  currencySymbol: string;
  enforceLimits: boolean;
  plans: PricingPlan[];
  updatedAt?: unknown;
}

export interface FaqItem {
  question: string;
  answer: string;
  category: string;
}

export interface TestimonialItem {
  name: string;
  role: string;
  organization: string;
  quote: string;
}

export interface SiteContentSettings {
  heroHeadline: string;
  heroSubheadline: string;
  aboutMission: string;
  aboutVision: string;
  aboutWhatIs: string;
  aboutHowAiWorks: string;
  aboutWhyChoose: string[];
  aboutGoals: string;
  contactEmail: string;
  contactLocation: string;
  socialLinks: {
    linkedin?: string;
    twitter?: string;
    youtube?: string;
    instagram?: string;
    facebook?: string;
  };
  faqs: FaqItem[];
  testimonials: TestimonialItem[];
  updatedAt?: unknown;
}

export interface UserSubscription {
  userId: string;
  userEmail?: string;
  planId: PlanTier;
  billingCycle: BillingCycle;
  status: 'active' | 'canceled' | 'past_due';
  source: 'stripe' | 'admin' | 'default';
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  currentPeriodEnd?: string;
  updatedAt?: unknown;
}

export type InterviewType =
  | 'HR'
  | 'Technical'
  | 'Behavioral'
  | 'Practical'
  | 'Managerial'
  | 'Expert'
  | 'Complete Mock';

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Executive';
export type InterviewStatus = 'in_progress' | 'completed' | 'abandoned';

export interface InterviewSession {
  id: string;
  userId: string;
  jobTitle: string;
  industry: string;
  experienceLevel: string;
  interviewType: InterviewType;
  difficulty: DifficultyLevel;
  language: string;
  durationMinutes: number;
  cvId?: string;
  cvContextSummary?: string;
  status: InterviewStatus;
  questionCount: number;
  targetQuestionCount: number;
  overallScore?: number;
  startedAt?: unknown;
  updatedAt?: unknown;
  completedAt?: unknown;
}

export interface AnswerScores {
  accuracy: number;
  relevance: number;
  communication: number;
  technical: number;
  problemSolving: number;
  clarity: number;
  practical: number;
}

export interface InterviewTurn {
  id: string;
  turnNumber: number;
  userId: string;
  question: string;
  questionCategory?: string;
  answer?: string;
  inputMode: 'text' | 'voice';
  scoreOverall?: number;
  scores?: AnswerScores;
  feedback?: string;
  exampleAnswer?: string;
  createdAt?: unknown;
}

export interface PerformanceReport {
  id: string;
  interviewId: string;
  userId: string;
  jobTitle: string;
  industry: string;
  interviewType?: string;
  experienceLevel?: string;
  overallScore: number;
  technicalKnowledge?: number;
  communication?: number;
  confidenceRating?: number;
  problemSolving?: number;
  answerQuality?: number;
  roleSuitability?: number;
  grammarFeedback?: string;
  languageNotes?: string;
  strengths?: string[];
  weaknesses?: string[];
  questionsToImprove?: string[];
  recommendations?: string[];
  suggestedPracticeQuestions?: string[];
  scoreDisclaimer?: string;
  summary: string;
  createdAt?: unknown;
}

export interface CvDocument {
  id: string;
  userId: string;
  fileName: string;
  fileType: string;
  targetJobTitle?: string;
  summary: string;
  education?: string[];
  experience?: string[];
  skills?: string[];
  projects?: string[];
  certifications?: string[];
  achievements?: string[];
  strengths?: string[];
  missingQualifications?: string[];
  suggestedQuestions?: string[];
  grammarIssues?: string[];
  wordingImprovements?: string[];
  improvedCareerSummary?: string;
  atsRecommendations?: string[];
  improvedCvText?: string;
  jobMatchScore?: number;
  jobMatchSummary?: string;
  createdAt?: unknown;
}

export type CvTemplate = 'classic' | 'modern' | 'minimal';

export interface CvExperienceItem {
  id: string;
  role: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  bullets: string;
}

export interface CvEducationItem {
  id: string;
  degree: string;
  institution: string;
  location: string;
  year: string;
  details: string;
}

export interface CvProjectItem {
  id: string;
  name: string;
  link: string;
  description: string;
}

export interface CvCertificationItem {
  id: string;
  name: string;
  issuer: string;
  year: string;
}

export interface CvLanguageItem {
  id: string;
  name: string;
  level: string;
}

export interface CvDraft {
  id?: string;
  userId: string;
  title: string;
  template: CvTemplate;
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  website: string;
  summary: string;
  experience: CvExperienceItem[];
  education: CvEducationItem[];
  skills: string[];
  projects: CvProjectItem[];
  certifications: CvCertificationItem[];
  languages: CvLanguageItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CareerPlan {
  id: string;
  userId: string;
  targetRole: string;
  industry: string;
  currentLevel?: string;
  skillGaps?: string[];
  recommendedRoles?: string[];
  learningRoadmap?: string[];
  portfolioProjects?: string[];
  weeklyPlan?: string[];
  practiceRecommendations?: string[];
  careerSuggestions?: string;
  createdAt?: unknown;
}

export type SupportTicketStatus = 'open' | 'in_progress' | 'reviewed' | 'resolved';
export type SupportTicketCategory = 'technical' | 'interview' | 'account' | 'payment' | 'report' | 'other';

export interface SupportTicket {
  id: string;
  userId: string;
  userEmail: string;
  name?: string;
  subject: string;
  category: SupportTicketCategory;
  message: string;
  status: SupportTicketStatus;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminLog {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  details: string;
  createdAt?: unknown;
}

export const DEFAULT_PUBLIC_SETTINGS: PublicSettings = {
  appName: 'AI Interview Pro',
  tagline: 'Structured, realistic interview preparation across every profession and experience level.',
  interviewerName: 'Clara Vance',
  interviewerTitle: 'Principal Talent & Technical Interviewer',
  interviewerAvatarUrl: '/src/assets/images/ai_interviewer_avatar_1798468588386.jpg',
  interviewerVoiceStyle: 'Calm, articulate, professional',
  interviewerAppearance: 'studio',
  whatsappNumber: '916304800781',
  whatsappDefaultMessage: 'Hello AI Interview Pro Admin, I need assistance with the application.',
  supportedLanguages: ['English', 'Spanish', 'French', 'German', 'Arabic', 'Hindi', 'Urdu', 'Portuguese', 'Mandarin', 'Japanese'],
  defaultDurationMinutes: 20,
  defaultDifficulty: 'Intermediate',
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  modelName: 'gemini-helium',
  systemInstructions:
    'Conduct realistic, fair, structured interviews tailored precisely to the candidate role, industry, seniority, and CV context. Ask one focused question at a time. Never invent credentials about the candidate. Never claim to measure vocal tone, accent, or speaking confidence from text transcripts.',
  evaluationCriteria: [
    'Accuracy',
    'Relevance',
    'Communication',
    'Technical Knowledge',
    'Problem-Solving',
    'Clarity',
    'Practical Understanding',
  ],
  maxQuestionsPerInterview: 8,
};

export const DEFAULT_PRICING_SETTINGS: PricingSettings = {
  currency: 'USD',
  currencySymbol: '$',
  enforceLimits: true,
  plans: [
    {
      id: 'free',
      name: 'Free Plan',
      tagline: 'Explore realistic interview practice at your own pace.',
      monthlyPrice: 0,
      yearlyPrice: 0,
      monthlyInterviewLimit: 10,
      features: [
        '10 AI interviews per month',
        'Basic interview feedback',
        'Overall interview score',
        'Limited practice questions',
      ],
    },
    {
      id: 'pro',
      name: 'Pro Plan',
      tagline: 'Built for active job seekers preparing across roles.',
      monthlyPrice: 19,
      yearlyPrice: 180,
      monthlyInterviewLimit: 25,
      highlighted: true,
      features: [
        '25 AI interviews per month',
        'Detailed performance & PDF reports',
        'AI resume & CV analysis',
        'Personalized improvement suggestions',
        'Multiple job categories & languages',
        'Full interview history & comparison',
      ],
    },
    {
      id: 'premium',
      name: 'Premium Plan',
      tagline: 'For senior candidates and intensive interview loops.',
      monthlyPrice: 39,
      yearlyPrice: 372,
      monthlyInterviewLimit: 0,
      features: [
        'Unlimited interviews (fair-use limits)',
        'Advanced AI interviewer depth',
        'Detailed skill-gap & grammar analysis',
        'Advanced downloadable reports',
        'Personalized career guidance roadmaps',
        'Priority support & WhatsApp assistance',
      ],
    },
  ],
};

export const DEFAULT_SITE_CONTENT: SiteContentSettings = {
  heroHeadline: 'Your Career. Your Future. Your AI Interview Coach.',
  heroSubheadline:
    'Prepare for HR, technical, behavioral, and executive interviews with adaptive one-question-at-a-time practice, voice transcription, CV analysis, and structured performance reports.',
  aboutMission:
    'To give every job seeker—across every industry, language, and experience level—access to fair, structured, and constructive interview preparation before stepping into a real hiring room.',
  aboutVision:
    'A hiring ecosystem where candidates communicate their true capabilities clearly, backed by actionable feedback rather than guesswork or generic question lists.',
  aboutWhatIs:
    'AI Interview Pro is a universal interview preparation platform that pairs adaptive Gemini AI questioning with optional voice transcription, local camera self-view, grounded CV analysis, itemized scoring rubrics, and career roadmaps.',
  aboutHowAiWorks:
    'Each interview runs on a server-side Gemini model guided by your selected job title, industry, experience level, difficulty, language, and optional CV summary. After every response, the evaluator scores written substance across accuracy, relevance, clarity, communication, technical depth, problem-solving, and practical understanding—never inventing facts about your background.',
  aboutWhyChoose: [
    'Works across technical, healthcare, finance, legal, engineering, operations, education, and executive roles.',
    'Honest, transparent scoring rubrics clearly labeled as AI-generated estimates rather than guaranteed hiring predictions.',
    'Strict candidate privacy: local-only camera preview, server-side API keys, and owner-isolated database security rules.',
    'End-to-end preparation from CV comparison and mock practice to downloadable PDF reports and weekly improvement plans.',
  ],
  aboutGoals:
    'We are committed to continuous accuracy, accessibility across languages, clear feedback without empty hype, and responsive human support when candidates need help.',
  contactEmail: 'towheedbegum136@gmail.com',
  contactLocation: 'Global · Online Platform',
  socialLinks: {
    linkedin: 'https://www.linkedin.com/in/ahadkhan-mohb-176030392',
    twitter: '',
    youtube: '',
    instagram: 'https://www.instagram.com/AI_interview_pro/',
    facebook: 'https://www.facebook.com/share/1FduStAPaK/',
  },
  faqs: [
    {
      category: 'Interviews',
      question: 'How does the AI Interview Room work?',
      answer:
        'Select your target role, industry, difficulty (Beginner, Intermediate, Advanced, or Executive), language, and optional CV. The interviewer asks one question at a time, listens via voice transcription or typed text, and adapts follow-up questions based on your actual responses.',
    },
    {
      category: 'Privacy',
      question: 'Is my camera video recorded or uploaded anywhere?',
      answer:
        'No. The camera toggle in the AI Interview Room provides a strictly local browser self-view so you can practice posture and framing privately. Video streams are never sent to or stored on our servers.',
    },
    {
      category: 'Scoring',
      question: 'Are AI interview scores guaranteed predictions of getting hired?',
      answer:
        'No. All scores, competency ratings, and wording-based confidence estimates are AI-generated practice estimates designed to highlight strengths and improvement areas. They are not guaranteed predictions of real hiring outcomes.',
    },
    {
      category: 'CV Analysis',
      question: 'Which CV file formats are supported?',
      answer:
        'You can upload PDF, DOCX, and TXT files up to 5 MB. We extract structured details directly from your document and never invent qualifications, employers, or achievements.',
    },
    {
      category: 'Billing',
      question: 'How do monthly and yearly subscriptions work?',
      answer:
        'You can toggle between monthly and yearly billing on the Pricing page and check out securely through Stripe Checkout when live Stripe billing is configured. Administrators can adjust plan pricing and monthly interview limits directly from the Admin Panel.',
    },
    {
      category: 'Support',
      question: 'How can I contact support or track a reported issue?',
      answer:
        'Submit a ticket on the Help & Support page to track its status across Open, In Progress, and Resolved. You can also reach out via the configured WhatsApp support button.',
    },
  ],
  testimonials: [],
};

export const SCORE_DISCLAIMER =
  'AI-generated scores and confidence ratings are estimates based strictly on response content and structure; they are not guaranteed predictions of hiring outcomes and do not measure live acoustic tone or facial expressions.';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'towheedbegum136@gmail.com';
