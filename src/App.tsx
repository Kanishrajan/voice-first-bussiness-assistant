import React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './lib/auth/AuthContext';
import { BrutalistButton, BrutalistPanel, LoadingSpinner } from './components/ui/BrutalistUI';
import { PublicLayout } from './components/layout/PublicLayout';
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
  const { loading, session, demoMode } = useAuth();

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

  return <>{children}</>;
}

function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="max-w-lg mx-auto px-4 py-16">
        <BrutalistPanel className="space-y-4">
          <span className="font-mono text-xs font-bold text-[#B65C3B]">404 — PAGE NOT FOUND</span>
          <h1 className="font-display text-2xl font-extrabold text-[#171717]">
            This route does not exist
          </h1>
          <p className="text-sm text-[#4A4A45]">
            The requested VoiceFirst page could not be found. Verify the URL or return to your
            workspace.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/">
              <BrutalistButton type="button" variant="primary">
                Return Home
              </BrutalistButton>
            </Link>
            <Link to="/dashboard">
              <BrutalistButton type="button" variant="secondary">
                Open Dashboard
              </BrutalistButton>
            </Link>
          </div>
        </BrutalistPanel>
      </div>
    </PublicLayout>
  );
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
            <Route path="/onboarding" element={<ProtectedRoute><OnboardingPage /></ProtectedRoute>} />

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

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
