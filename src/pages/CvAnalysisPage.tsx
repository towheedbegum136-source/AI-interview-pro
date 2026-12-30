import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileText, Loader2, Play, Trash2, Upload } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { postFormData } from '../lib/api';
import { db, formatFirestoreTimestamp, handleFirestoreError, OperationType, timestampToMillis } from '../lib/firebase';
import { downloadImprovedCvPdf } from '../lib/pdfReport';
import type { CvDocument } from '../types';

export function CvAnalysisPage({
  onNavigate,
  onUseCvForInterview,
}: {
  onNavigate: (path: string) => void;
  onUseCvForInterview: (cvId: string) => void;
}) {
  const { user } = useAuth();
  const { aiSettings } = useSettings();

  const [file, setFile] = useState<File | null>(null);
  const [targetJobTitle, setTargetJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');

  const [cvs, setCvs] = useState<CvDocument[]>([]);
  const [selectedCv, setSelectedCv] = useState<CvDocument | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [copiedImproved, setCopiedImproved] = useState(false);
  const [pdfNotice, setPdfNotice] = useState('');

  const loadCvs = async () => {
    if (!user) return;
    setLoadingList(true);
    try {
      const snap = await getDocs(query(collection(db, 'cvDocuments'), where('userId', '==', user.uid), limit(20)));
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CvDocument, 'id'>) }))
        .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      setCvs(list);
      if (list.length > 0 && !selectedCv) setSelectedCv(list[0]);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'cvDocuments');
      } catch {
        setError('Unable to load saved CV analyses.');
      }
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void loadCvs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user) return;
    if (!user.emailVerified) {
      setError('Please verify your email address before saving CV analyses.');
      return;
    }
    if (!file) {
      setError('Please choose a PDF, DOCX, or TXT CV file to analyze.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('CV file must be 5 MB or smaller.');
      return;
    }

    setAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append('cv', file);
      formData.append('targetJobTitle', targetJobTitle.trim());
      formData.append('jobDescription', jobDescription.trim());
      formData.append('modelName', aiSettings.modelName);

      const analysis = await postFormData<Omit<CvDocument, 'id' | 'userId' | 'createdAt'>>(
        '/api/cv/analyze',
        formData,
      );

      const ref = await addDoc(collection(db, 'cvDocuments'), {
        userId: user.uid,
        fileName: analysis.fileName,
        fileType: analysis.fileType,
        targetJobTitle: analysis.targetJobTitle || '',
        summary: analysis.summary,
        education: analysis.education || [],
        experience: analysis.experience || [],
        skills: analysis.skills || [],
        projects: analysis.projects || [],
        certifications: analysis.certifications || [],
        achievements: analysis.achievements || [],
        strengths: analysis.strengths || [],
        missingQualifications: analysis.missingQualifications || [],
        suggestedQuestions: analysis.suggestedQuestions || [],
        grammarIssues: analysis.grammarIssues || [],
        wordingImprovements: analysis.wordingImprovements || [],
        improvedCareerSummary: (analysis.improvedCareerSummary || '').slice(0, 2500),
        atsRecommendations: analysis.atsRecommendations || [],
        improvedCvText: (analysis.improvedCvText || '').slice(0, 15000),
        jobMatchScore: analysis.jobMatchScore || 0,
        jobMatchSummary: analysis.jobMatchSummary || '',
        createdAt: serverTimestamp(),
      });

      const saved: CvDocument = {
        id: ref.id,
        userId: user.uid,
        ...analysis,
        createdAt: new Date().toISOString(),
      };
      setCvs((prev) => [saved, ...prev]);
      setSelectedCv(saved);
      setFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CV analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'cvDocuments', id));
      setCvs((prev) => prev.filter((c) => c.id !== id));
      if (selectedCv?.id === id) setSelectedCv(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `cvDocuments/${id}`);
    }
  };

  const renderListBlock = (title: string, items?: string[]) => (
    <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      {items && items.length > 0 ? (
        <ul className="mt-2 space-y-1.5 text-sm text-slate-600 dark:text-slate-400 list-disc pl-5">
          {items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Not stated in the uploaded CV.
        </p>
      )}
    </div>
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          CV Analysis & Job Comparison
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Upload a PDF, DOCX, or TXT CV to extract verified details, catch grammar issues, get ATS recommendations, compare against a job description, and generate a polished improved CV preserving your real experience.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload Form & Saved List */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={(e) => void handleAnalyze(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Upload CV Document
            </h2>

            <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center cursor-pointer hover:border-blue-600 transition-colors">
              <Upload className="w-6 h-6 mx-auto text-slate-400 mb-2" />
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                {file ? file.name : 'Choose PDF, DOCX, or TXT file'}
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">
                Maximum 5 MB · No raw binary stored in database
              </span>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Target job title (optional)
              </label>
              <input
                type="text"
                value={targetJobTitle}
                onChange={(e) => setTargetJobTitle(e.target.value)}
                placeholder="e.g., Financial Analyst"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Job description for match comparison (optional)
              </label>
              <textarea
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste a job posting here to compare qualifications and skills..."
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <button
              type="submit"
              disabled={analyzing || !file}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50"
            >
              {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              <span>{analyzing ? 'Analyzing CV...' : 'Analyze CV'}</span>
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Saved Analyses
            </h2>
            {loadingList ? (
              <p className="text-sm text-slate-500">Loading...</p>
            ) : cvs.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No CV analyses saved yet.
              </p>
            ) : (
              <div className="space-y-2">
                {cvs.map((cv) => (
                  <div
                    key={cv.id}
                    className={`p-3 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selectedCv?.id === cv.id
                        ? 'border-blue-700 bg-blue-50/60 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                    onClick={() => setSelectedCv(cv)}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {cv.fileName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {cv.fileType} · {formatFirestoreTimestamp(cv.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(cv.id);
                      }}
                      aria-label="Delete CV analysis"
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Analysis Detail Panel */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
          {!selectedCv ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Select or upload a CV to view analysis
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Structured findings and tailored interview questions will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedCv.fileType} · Analyzed {formatFirestoreTimestamp(selectedCv.createdAt)}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
                    {selectedCv.fileName}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUseCvForInterview(selectedCv.id);
                    onNavigate('/start-interview');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4" />
                  <span>Interview Using This CV</span>
                </button>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {selectedCv.summary}
              </p>

              {(selectedCv.jobMatchScore ?? 0) > 0 && (
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Job Description Match Score
                    </span>
                    <span className="font-mono tabular-nums text-lg font-semibold text-blue-700 dark:text-blue-400">
                      {selectedCv.jobMatchScore}/100
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    {selectedCv.jobMatchSummary}
                  </p>
                </div>
              )}

              {renderListBlock('Extracted Skills', selectedCv.skills)}
              {renderListBlock('Experience', selectedCv.experience)}
              {renderListBlock('Education', selectedCv.education)}
              {renderListBlock('Projects', selectedCv.projects)}
              {renderListBlock('Certifications', selectedCv.certifications)}
              {renderListBlock('Achievements', selectedCv.achievements)}
              {renderListBlock('Key Strengths', selectedCv.strengths)}
              {renderListBlock('Missing Qualifications & Skill Gaps', selectedCv.missingQualifications)}
              {selectedCv.improvedCareerSummary && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Suggested Stronger Career Summary
                    </h3>
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard?.writeText(selectedCv.improvedCareerSummary || '')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5">
                    {selectedCv.improvedCareerSummary}
                  </p>
                </div>
              )}
              {selectedCv.grammarIssues && selectedCv.grammarIssues.length > 0 &&
                renderListBlock('Grammar, Spelling & Phrasing Issues Detected', selectedCv.grammarIssues)}
              {selectedCv.wordingImprovements && selectedCv.wordingImprovements.length > 0 &&
                renderListBlock('Stronger Professional Wording Suggestions', selectedCv.wordingImprovements)}
              {selectedCv.atsRecommendations && selectedCv.atsRecommendations.length > 0 &&
                renderListBlock('ATS Compatibility Recommendations', selectedCv.atsRecommendations)}
              {selectedCv.improvedCvText && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Improved ATS-Friendly CV
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Preserves only your real qualifications and experience. Review bracketed placeholders before sending.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(selectedCv.improvedCvText || '');
                          setCopiedImproved(true);
                          window.setTimeout(() => setCopiedImproved(false), 1800);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {copiedImproved ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedImproved ? 'Copied' : 'Copy CV'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          downloadImprovedCvPdf(
                            selectedCv.improvedCvText || '',
                            selectedCv.fileName,
                            selectedCv.targetJobTitle,
                          );
                          setPdfNotice('Improved CV PDF downloaded successfully.');
                          window.setTimeout(() => setPdfNotice(''), 3500);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white shadow-[0_4px_14px_rgba(37,99,235,0.28)] transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([selectedCv.improvedCvText || ''], { type: 'text/plain;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          const slug = selectedCv.fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-');
                          a.download = `${slug}-improved.txt`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download .txt</span>
                      </button>
                    </div>
                  </div>
                  {pdfNotice && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{pdfNotice}</span>
                    </div>
                  )}
                  <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 leading-relaxed max-h-96 overflow-y-auto">
                    {selectedCv.improvedCvText}
                  </pre>
                </div>
              )}
              {renderListBlock('Suggested Interview Questions (Based on Your CV)', selectedCv.suggestedQuestions)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
