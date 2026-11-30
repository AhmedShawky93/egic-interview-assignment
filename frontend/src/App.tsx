import { BarChart3, CarFront, CreditCard, Globe, MapPin } from 'lucide-react';
import egicLogo from './assets/logo.png';
import { translations } from './translations/translations';
import { useUiStore, type ActiveTab } from './store/useUiStore';
import { CarsProductsPage } from './features/cars/CarsProductsPage';
import { NationalIdReaderPage } from './features/national-id/NationalIdReaderPage';
import { LocationsMapPage } from './features/locations/LocationsMapPage';
import { ReportingAutomationPage } from './features/reports/ReportingAutomationPage';

export function App() {
  const language = useUiStore((s) => s.language);
  const activeTab = useUiStore((s) => s.activeTab);
  const toggleLanguage = useUiStore((s) => s.toggleLanguage);
  const setActiveTab = useUiStore((s) => s.setActiveTab);

  const t = translations[language];

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'cars', label: t.tabCars, icon: <CarFront className="h-4 w-4" /> },
    { id: 'national-id', label: t.tabNationalId, icon: <CreditCard className="h-4 w-4" /> },
    { id: 'locations', label: t.tabLocations, icon: <MapPin className="h-4 w-4" /> },
    { id: 'reports', label: t.tabReports, icon: <BarChart3 className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8FA]">
      <header className="sticky top-0 z-30 border-b border-[#DDE3EA] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-2.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <img
                src={egicLogo}
                alt="EGIC"
                className="h-11 w-11 shrink-0 rounded-lg object-contain"
              />
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                {t.appTitle}
              </h1>
            </div>

            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              <Globe className="h-3.5 w-3.5 text-[#146C3B]" />
              <span>{language === 'en' ? 'العربية' : 'EN'}</span>
            </button>
          </div>

          <nav className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'bg-[#146C3B] text-white shadow-xs'
                      : 'border border-transparent bg-slate-100/70 text-slate-700 hover:border-[#DDE3EA] hover:bg-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden items-center lg:flex">
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#146C3B] hover:text-[#146C3B]"
            >
              <Globe className="h-3.5 w-3.5 text-[#146C3B]" />
              <span>{language === 'en' ? 'العربية' : 'English'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'cars' && <CarsProductsPage />}
        {activeTab === 'national-id' && <NationalIdReaderPage />}
        {activeTab === 'locations' && <LocationsMapPage />}
        {activeTab === 'reports' && <ReportingAutomationPage />}
      </main>
    </div>
  );
}

export default App;
