import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './lib/auth/AuthContext';
import { LoadingSpinner } from './components/ui/BrutalistUI';
import { LandingPage } from './features/public/LandingPage';
import {
  AboutPage,
  FeaturesPage,
  HowItWorksPage,
  PublicPricingPage,
} from './features/public/PublicInfoPages';
import {
  AuthCallbackPage,
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './features/auth/AuthPages';
import { OnboardingPage } from './features/onboarding/OnboardingPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { VoiceAssistantPage } from './features/assistant/VoiceAssistantPage';
import { ProductsPage } from './features/products/ProductsPage';
import { InventoryPage, SuppliersPage } from './features/suppliers/SuppliersInventoryPage';
import { CostAnalysisPage, PricingEnginePage } from './features/pricing/CostPricingPages';
import { MarketingStudioPage } from './features/marketing/MarketingStudioPage';
import { CatalogueStudioPage, PublicCatalogueViewPage } from './features/catalogue/CataloguePages';
import { AnalyticsPage, LocationsPage } from './features/analytics/AnalyticsAndLocationsPages';
import { BusinessProfilePage, SettingsPage } from './features/business/BusinessAndSettingsPages';

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { loading, session, demoMode, businesses } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F2]">
        <LoadingSpinner label="Verifying workspace session..." />
      </div>
    );
  }

  if (!session && !demoMode) {
    return <Navigate to="/login" replace />;
  }

  if (session && !demoMode && businesses.length === 0 && window.location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Website */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/pricing" element={<PublicPricingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/catalogue/share/:slug" element={<PublicCatalogueViewPage />} />

            {/* Onboarding */}
            <Route path="/onboarding" element={<OnboardingPage />} />

            {/* Authenticated Application */}
            <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
            <Route path="/assistant" element={<ProtectedRoute><VoiceAssistantPage /></ProtectedRoute>} />
            <Route path="/business" element={<ProtectedRoute><BusinessProfilePage /></ProtectedRoute>} />
            <Route path="/products" element={<ProtectedRoute><ProductsPage /></ProtectedRoute>} />
            <Route path="/products/new" element={<ProtectedRoute><ProductsPage defaultCreateOpen /></ProtectedRoute>} />
            <Route path="/inventory" element={<ProtectedRoute><InventoryPage /></ProtectedRoute>} />
            <Route path="/suppliers" element={<ProtectedRoute><SuppliersPage /></ProtectedRoute>} />
            <Route path="/cost-analysis" element={<ProtectedRoute><CostAnalysisPage /></ProtectedRoute>} />
            <Route path="/pricing-engine" element={<ProtectedRoute><PricingEnginePage /></ProtectedRoute>} />
            <Route path="/marketing" element={<ProtectedRoute><MarketingStudioPage /></ProtectedRoute>} />
            <Route path="/catalogue" element={<ProtectedRoute><CatalogueStudioPage /></ProtectedRoute>} />
            <Route path="/analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
            <Route path="/locations" element={<ProtectedRoute><LocationsPage /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
