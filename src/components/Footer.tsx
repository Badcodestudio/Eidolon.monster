import React from 'react';
import { Link } from 'react-router-dom';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-[#050608] border-t border-white/5 pt-16 pb-12 text-sm text-gray-400">
      <div className="max-w-7xl mx-auto px-6 sm:px-12">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-10 pb-12 border-b border-white/5">
          {/* Brand Info */}
          <div className="md:col-span-2 space-y-4">
            <Link to="/" className="inline-block">
              <span className="text-2xl font-extrabold tracking-tight text-white">
                Eidolon<span className="text-gray-400 font-normal">.monster</span>
              </span>
            </Link>
            <p className="text-xs text-gray-400 max-w-sm leading-relaxed">
              Named after ancient Greek <span className="text-gray-300 italic font-serif">εἴδωλον</span>—the phantom apparition or spirit-double. High-fidelity generative character design for mature digital artists, worldbuilders, and dark fantasy creators.
            </p>
          </div>

          {/* Platform Column */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-white mb-4">Platform</h4>
            <ul className="space-y-2.5 text-xs text-gray-400">
              <li><a href="/#gallery" className="hover:text-emerald-400 transition-colors">Gallery</a></li>
              <li><a href="/#features" className="hover:text-emerald-400 transition-colors">Features</a></li>
              <li><Link to="/pricing" className="hover:text-emerald-400 transition-colors">Pricing</Link></li>
              <li><Link to="/docs" className="hover:text-emerald-400 transition-colors">Docs</Link></li>
            </ul>
          </div>

          {/* Company Column */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-white mb-4">Company</h4>
            <ul className="space-y-2.5 text-xs text-gray-400">
              <li><Link to="/about" className="hover:text-emerald-400 transition-colors">About</Link></li>
              <li><a href="mailto:contact@eidolon.monster" className="hover:text-emerald-400 transition-colors">Contact</a></li>
            </ul>
          </div>

          {/* Legal Column */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-white mb-4">Legal</h4>
            <ul className="space-y-2.5 text-xs text-gray-400">
              <li><Link to="/legal" className="hover:text-emerald-400 transition-colors">Terms of Service</Link></li>
              <li><Link to="/legal?tab=licence" className="hover:text-emerald-400 transition-colors">Licence & Ownership</Link></li>
              <li><Link to="/legal?tab=privacy" className="hover:text-emerald-400 transition-colors">Privacy Policy</Link></li>
              <li><Link to="/legal?tab=billing" className="hover:text-emerald-400 transition-colors">Refund & Billing</Link></li>
              <li><Link to="/legal?tab=aup" className="hover:text-emerald-400 transition-colors">Content & 18+ Rules</Link></li>
              <li><span className="inline-block mt-2 px-2 py-1 bg-white/5 border border-white/10 rounded text-[10px] text-gray-400">Age 18+ Only</span></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-400 gap-4">
          <p>© 2026 Eidolon.monster. All rights reserved.</p>
          <p className="text-[11px] text-gray-400">
            Strictly for adult creators (18+).
          </p>
        </div>
      </div>
    </footer>
  );
};
