import React, { createContext, useContext, useState } from 'react';

export type LangCode = 'en' | 'te' | 'hi';

const MESSAGES: Record<LangCode, Record<string, string>> = {
  en: {
    brand: 'RamReddy Caresync',
    tagline: 'Your Health. Our Priority.',
    goodMorning: 'Good Morning',
    homeSubtitle: "Let's take care of your health today.",
    searchPlaceholder: 'Search doctors, symptoms, hospitals...',
    heroTitle: 'Your Health, Our Priority',
    heroDesc: 'Find trusted doctors and book appointments effortlessly.',
    bookAppointment: 'Book Appointment',
    quickServices: 'Quick Healthcare Services',
    popularSpecs: 'Complete Health Solutions',
    upcomingApt: 'Upcoming Appointment',
    recommendedDocs: 'Recommended Doctors',
    availableToday: 'Available Doctors Today',
    nearbyHospitals: 'Nearby Hospitals',
    emergencyTitle: '24x7 Emergency Assistance',
    emergencyDisclaimer: 'RamReddy Caresync appointment booking is not a substitute for emergency medical care. For life-threatening symptoms, call 108 / 112 immediately.',
    navHome: 'Home',
    navDoctors: 'Find Doctors',
    navAppointments: 'Appointments',
    navRecords: 'Health Records',
    navProfile: 'Profile',
    confirmAppointment: 'Confirm Appointment',
    demoTitle: 'Welcome to RamReddy Caresync',
    demoSubtitle: 'One Platform. Connected Healthcare.',
    demoDesc: 'Experience a smarter way to manage healthcare across Reddy Hospital Management.',
  },
  te: {
    brand: 'రామ్‌రెడ్డి కేర్‌సింక్ (RamReddy Caresync)',
    tagline: 'మీ ఆరోగ్యం. మా ప్రాధాన్యత.',
    goodMorning: 'శుభోదయం',
    homeSubtitle: 'ఈరోజు మీ ఆరోగ్యంపై శ్రద్ధ వహిద్దాం.',
    searchPlaceholder: 'డాక్టర్లు, లక్షణాలు, ఆసుపత్రులను వెతకండి...',
    heroTitle: 'మీ ఆరోగ్యం, మా ప్రాధాన్యత',
    heroDesc: 'నమ్మకమైన డాక్టర్లను కనుగొని సులభంగా అపాయింట్‌మెంట్ బుక్ చేయండి.',
    bookAppointment: 'అపాయింట్‌మెంట్ బుక్ చేయండి',
    quickServices: 'త్వరిత ఆరోగ్య సేవలు',
    popularSpecs: 'ప్రధాన వైద్య విభాగాలు',
    upcomingApt: 'రాబోయే అపాయింట్‌మెంట్',
    recommendedDocs: 'సిఫార్సు చేసిన డాక్టర్లు',
    availableToday: 'ఈరోజు అందుబాటులో ఉన్న డాక్టర్లు',
    nearbyHospitals: 'సమీప ఆసుపత్రులు',
    emergencyTitle: '24x7 అత్యవసర సహాయం',
    emergencyDisclaimer: 'ఈ ప్లాట్‌ఫారమ్ అత్యవసర వైద్య సేవలకు ప్రత్యామ్నాయం కాదు. అత్యవసర పరిస్థితుల్లో వెంటనే 108 / 112 కు కాల్ చేయండి.',
    navHome: 'హోమ్',
    navDoctors: 'డాక్టర్లు',
    navAppointments: 'అపాయింట్‌మెంట్లు',
    navRecords: 'రికార్డులు',
    navProfile: 'ప్రొఫైల్',
    confirmAppointment: 'అపాయింట్‌మెంట్ నిర్ధారించండి',
    demoTitle: 'రామ్‌రెడ్డి కేర్‌సింక్ (RamReddy Caresync) కు స్వాగతం',
    demoSubtitle: 'ఒకే ప్లాట్‌ఫారమ్. అనుసంధానిత ఆరోగ్య సంరక్షణ.',
    demoDesc: 'రెడ్డి హాస్పిటల్ మేనేజ్‌మెంట్ ద్వారా స్మార్ట్ హెల్త్‌కేర్ అనుభవాన్ని పొందండి.',
  },
  hi: {
    brand: 'रामरेड्डी केयरसिंक (RamReddy Caresync)',
    tagline: 'आपका स्वास्थ्य। हमारी प्राथमिकता।',
    goodMorning: 'सुप्रभात',
    homeSubtitle: 'आज आपके स्वास्थ्य का ख्याल रखते हैं।',
    searchPlaceholder: 'डॉक्टर, लक्षण, अस्पताल खोजें...',
    heroTitle: 'आपका स्वास्थ्य, हमारी प्राथमिकता',
    heroDesc: 'भरोसेमंद डॉक्टर खोजें और आसानी से अपॉइंटमेंट बुक करें।',
    bookAppointment: 'अपॉइंटमेंट बुक करें',
    quickServices: 'त्वरित स्वास्थ्य सेवाएँ',
    popularSpecs: 'प्रमुख चिकित्सा विभाग',
    upcomingApt: 'आगामी अपॉइंटमेंट',
    recommendedDocs: 'अनुशंसित डॉक्टर',
    availableToday: 'आज उपलब्ध डॉक्टर',
    nearbyHospitals: 'नज़दीकी अस्पताल',
    emergencyTitle: '24x7 आपातकालीन सहायता',
    emergencyDisclaimer: 'यह प्लेटफ़ॉर्म आपातकालीन चिकित्सा देखभाल का विकल्प नहीं है। गंभीर लक्षणों के लिए तुरंत 108 / 112 पर कॉल करें।',
    navHome: 'होम',
    navDoctors: 'डॉक्टर खोजें',
    navAppointments: 'अपॉइंटमेंट',
    navRecords: 'स्वास्थ्य रिकॉर्ड',
    navProfile: 'प्रोफ़ाइल',
    confirmAppointment: 'अपॉइंटमेंट कन्फर्म करें',
    demoTitle: 'RamReddy Caresync में आपका स्वागत है',
    demoSubtitle: 'एक प्लेटफ़ॉर्म। जुड़ी हुई स्वास्थ्य सेवा।',
    demoDesc: 'रेड्डी हॉस्पिटल मैनेजमेंट के साथ स्मार्ट हेल्थकेयर का अनुभव करें।',
  },
};

interface I18nContextValue {
  lang: LangCode;
  setLang: (l: LangCode) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => undefined,
  t: (k) => k,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<LangCode>('en');
  const t = (key: string) => MESSAGES[lang]?.[key] || MESSAGES.en[key] || key;
  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
