import React from 'react';
import { Code2, BookOpen, GraduationCap, Lightbulb, ArrowUpRight } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { AssistantIcon } from './assistantIcons';

const SUGGESTION_CARDS = [
  {
    id: 'explain',
    title: 'Explain a programming concept',
    subtitle: 'Recursion, async/await, or REST APIs made simple',
    prompt: 'Explain how async/await works in Python and JavaScript using simple real-world analogies and short code examples.',
    icon: BookOpen,
    assistantId: 'coding',
    color: 'text-[#14B8A6] dark:text-[#22D3EE] bg-[#14B8A6]/10',
  },
  {
    id: 'python',
    title: 'Write a Python program',
    subtitle: 'Clean, commented code ready to run',
    prompt: 'Write a clean Python program for a command-line to-do list app that saves tasks to a JSON file, with proper error handling.',
    icon: Code2,
    assistantId: 'coding',
    color: 'text-[#3B82F6] bg-[#3B82F6]/10',
  },
  {
    id: 'exams',
    title: 'Help me prepare for exams',
    subtitle: 'Study plans, summaries & practice quizzes',
    prompt: 'Help me prepare for an upcoming computer science exam. Create a concise 7-day study plan with active recall techniques and a 3-question sample quiz on data structures.',
    icon: GraduationCap,
    assistantId: 'study',
    color: 'text-[#8B5CF6] bg-[#8B5CF6]/10',
  },
  {
    id: 'ideas',
    title: 'Generate creative ideas',
    subtitle: 'Projects, stories, startups & content',
    prompt: 'Generate 6 original and practical side-project ideas that combine AI with everyday productivity or learning, including a quick MVP description for each.',
    icon: Lightbulb,
    assistantId: 'creative',
    color: 'text-amber-500 bg-amber-500/10',
  },
];

export default function WelcomeScreen({
  onSelectPrompt,
  assistants = [],
  selectedAssistantId = 'general',
  onSelectAssistant,
}) {
  const activeAssistant = assistants.find((a) => a.id === selectedAssistantId);

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-10 max-w-3xl mx-auto w-full animate-fade-up">
      {/* Official MiniGPT Symbol */}
      <div className="relative mb-5">
        <div
          className="absolute -inset-4 rounded-full blur-2xl opacity-20 dark:opacity-25 pointer-events-none"
          style={{
            background: 'radial-gradient(circle, #22D3EE 0%, #14B8A6 50%, #8B5CF6 100%)',
          }}
        />
        <BrandLogo size={68} showWordmark={false} className="relative" />
      </div>

      {/* Greeting */}
      <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-center text-[var(--text-primary)] mb-2.5">
        Hello! Welcome to Mini<span className="text-[#0D9488] dark:text-[#22D3EE]">GPT</span>
      </h1>
      <p className="text-[15px] sm:text-base text-center text-[var(--text-muted)] max-w-lg leading-relaxed mb-7">
        Your personal AI assistant. What would you like to explore today?
      </p>

      {/* Subtle Assistant Mode Pills */}
      {assistants.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
          {assistants.slice(0, 6).map((assistant) => {
            const active = assistant.id === selectedAssistantId;
            return (
              <button
                key={assistant.id}
                onClick={() => onSelectAssistant?.(assistant.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all focus-ring ${
                  active
                    ? 'border-[#14B8A6]/60 bg-[#14B8A6]/12 text-[#0D9488] dark:text-[#22D3EE]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
                title={assistant.description}
              >
                <AssistantIcon name={assistant.icon} className="w-3.5 h-3.5" />
                <span>{assistant.name.replace(' Assistant', '')}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Four Required Suggestion Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 w-full">
        {SUGGESTION_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              onClick={() => onSelectPrompt?.(card.prompt, card.assistantId)}
              className="group surface-card rounded-2xl p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#14B8A6]/45 dark:hover:border-[#22D3EE]/40 focus-ring"
            >
              <div className="flex items-start justify-between gap-2 mb-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.color}`}>
                  <Icon className="w-[18px] h-[18px]" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
              </div>
              <div className="font-semibold text-sm text-[var(--text-primary)] mb-1">
                {card.title}
              </div>
              <div className="text-xs text-[var(--text-muted)] leading-relaxed">
                {card.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {activeAssistant && (
        <p className="mt-7 text-[11px] text-[var(--text-muted)] text-center">
          Active mode: <span className="font-medium text-[var(--text-soft)]">{activeAssistant.name}</span> — Chat • Learn • Create
        </p>
      )}
    </div>
  );
}
