import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth/AuthContext';
import { BrutalistButton } from '../ui/BrutalistUI';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { session, demoMode } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F2] text-[#171717]">
      <header className="sticky top-0 z-40 bg-white border-b-2 border-[#171717]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display text-xl font-extrabold tracking-tight text-[#171717] whitespace-nowrap shrink-0"
          >
            VoiceFirst
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#171717]">
            <Link to="/features" className="hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Features
            </Link>
            <Link to="/how-it-works" className="hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              How It Works
            </Link>
            <Link to="/pricing" className="hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Pricing
            </Link>
            <Link to="/about" className="hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              About
            </Link>
            {!session && (
              <Link to="/login" className="hover:underline underline-offset-4 whitespace-nowrap shrink-0">
                Sign In
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <BrutalistButton
              size="sm"
              variant="primary"
              onClick={() => navigate(session || demoMode ? '/dashboard' : '/register')}
            >
              {session || demoMode ? 'Open Workspace' : 'Start Free'}
            </BrutalistButton>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-white border-t-2 border-[#171717]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2">
            <p className="font-display text-lg font-extrabold text-[#171717]">VoiceFirst</p>
            <p className="text-sm text-[#4A4A45] mt-2 max-w-md">
              Speak Once. Build Your Business. AI-powered costing, pricing, marketing, and digital
              catalogues built for artisans, shop owners, and local manufacturers across India.
            </p>
          </div>
          <div>
            <p className="text-sm font-bold text-[#171717] mb-3">Platform</p>
            <ul className="space-y-2 text-sm text-[#4A4A45]">
              <li><Link to="/features" className="hover:text-[#171717]">Features</Link></li>
              <li><Link to="/how-it-works" className="hover:text-[#171717]">How It Works</Link></li>
              <li><Link to="/pricing" className="hover:text-[#171717]">Pricing</Link></li>
              <li><Link to="/about" className="hover:text-[#171717]">About</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-bold text-[#171717] mb-3">Access</p>
            <ul className="space-y-2 text-sm text-[#4A4A45]">
              <li><Link to="/login" className="hover:text-[#171717]">Sign In</Link></li>
              <li><Link to="/register" className="hover:text-[#171717]">Create Account</Link></li>
              <li><Link to="/forgot-password" className="hover:text-[#171717]">Password Recovery</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[#171717]/15 py-4 px-4 sm:px-6 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between text-xs text-[#4A4A45] gap-2">
          <span>VoiceFirst Micro-Commerce Intelligence</span>
          <span>Madurai, Tamil Nadu · Currency: INR (₹)</span>
        </div>
      </footer>
    </div>
  );
}
