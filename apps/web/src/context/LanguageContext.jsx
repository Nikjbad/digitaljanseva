import React, { createContext, useContext, useState } from 'react';

const dict = {
  en: {
    brand: 'DigitalJanSeva',
    heroHeading: 'All Your Government Forms. One Simple Platform.',
    heroSubheading: 'Find government services, prepare applications, manage documents and get assistance in your preferred language.',
    searchPlaceholder: 'Search PAN Card, Scholarship, Government Jobs, Certificates...',
    searchBtn: 'Search',
    navServices: 'Services',
    navJobs: 'Govt Jobs',
    navScholarships: 'Scholarships',
    navCertificates: 'Certificates',
    navHelp: 'Help Center',
    navLogin: 'Login',
    navRegister: 'Create Account',
    popularServices: 'Popular Government Services',
    browseCategory: 'Browse by Category',
    browseState: 'Browse by State',
    upcomingDeadlines: 'Upcoming Application Deadlines',
    prepareNow: 'Prepare Application',
  },
  hi: {
    brand: 'डिजिटल जनसेवा',
    heroHeading: 'आपके सभी सरकारी फॉर्म। एक आसान मंच।',
    heroSubheading: 'सरकारी सेवाएँ खोजें, आवेदन तैयार करें, दस्तावेज़ सुरक्षित रखें और अपनी भाषा में सहायता प्राप्त करें।',
    searchPlaceholder: 'पैन कार्ड, छात्रवृत्ति, सरकारी नौकरी, प्रमाण पत्र खोजें...',
    searchBtn: 'खोजें',
    navServices: 'सेवाएँ',
    navJobs: 'सरकारी नौकरी',
    navScholarships: 'छात्रवृत्ति',
    navCertificates: 'प्रमाण पत्र',
    navHelp: 'सहायता केंद्र',
    navLogin: 'लॉगिन',
    navRegister: 'खाता बनाएँ',
    popularServices: 'लोकप्रिय सरकारी सेवाएँ',
    browseCategory: 'श्रेणी के अनुसार खोजें',
    browseState: 'राज्य के अनुसार खोजें',
    upcomingDeadlines: 'आगामी अंतिम तिथियाँ',
    prepareNow: 'आवेदन तैयार करें',
  },
};

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => (localStorage.getItem('jansathi_lang') === 'hi' ? 'hi' : 'en'));
  const toggleLang = () => {
    const next = lang === 'en' ? 'hi' : 'en';
    setLangState(next);
    localStorage.setItem('jansathi_lang', next);
  };
  const t = (k) => dict[lang][k] || dict.en[k] || k;
  return <LanguageContext.Provider value={{ lang, toggleLang, t }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
