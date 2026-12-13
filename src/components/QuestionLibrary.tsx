import React, { useMemo, useState } from 'react';
import { Mic, Search } from 'lucide-react';
import { FAQ_CATEGORIES, FAQ_LIBRARY } from '../data/faqLibrary';
import type { FaqQuestion } from '../types';

interface QuestionLibraryProps {
  onPracticeQuestion: (q: FaqQuestion) => void;
}

export const QuestionLibrary: React.FC<QuestionLibraryProps> = ({ onPracticeQuestion }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>(FAQ_LIBRARY[0].id);

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return FAQ_LIBRARY.filter((q) => {
      const catMatch = selectedCategory === 'All' || q.category === selectedCategory;
      const textMatch =
        !term ||
        q.question.toLowerCase().includes(term) ||
        q.category.toLowerCase().includes(term) ||
        q.purpose.toLowerCase().includes(term);
      return catMatch && textMatch;
    });
  }, [selectedCategory, searchTerm]);

  const activeQuestion =
    filtered.find((q) => q.id === selectedId) || filtered[0] || FAQ_LIBRARY[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Frequently Asked Questions Library
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Master essential interview questions using natural, personalized structure rather than memorizing scripts.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search questions or categories..."
            className="w-full pl-10 pr-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FAQ_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
              No questions matched your filter.
            </div>
          ) : (
            filtered.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setSelectedId(q.id)}
                className={`w-full text-left p-4 transition-colors ${
                  activeQuestion.id === q.id
                    ? 'bg-blue-50/70 dark:bg-blue-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">{q.category}</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                  {q.question}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {activeQuestion.category}
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {activeQuestion.question}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onPracticeQuestion(activeQuestion)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Practice & Compare Structure</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Question Purpose
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {activeQuestion.purpose}
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                What the Interviewer Expects
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {activeQuestion.interviewerExpects}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Recommended Answer Structure
            </h3>
            <ol className="list-decimal list-inside space-y-1.5 text-sm text-slate-800 dark:text-slate-200">
              {activeQuestion.recommendedStructure.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold">Reference Example (Adapt to Your Own Voice)</span>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              “{activeQuestion.exampleAnswer}”
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
