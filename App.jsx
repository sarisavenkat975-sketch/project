import React, { Suspense, lazy, useState, useEffect, useRef } from 'react';
import { ShieldCheck, Menu, X, ChevronRight, LayoutDashboard, MessageSquare, Vote as VoteIcon, CheckCircle2, HelpCircle, Lock, ArrowRight, User, MapPin, Phone, CreditCard, Hash, AlertCircle, Mic, MicOff, Volume2, VolumeX, Pause, Camera, } from 'lucide-react';
import { AppView } from './types.js';
import { INITIAL_CANDIDATES, SYSTEM_INFO } from './constants.js';
import { getVotingSupport } from './services/geminiService.js';
import {
    processRegistrationRecord as processRegistrationRecordRequest,
    storePhotoCaptureResult,
} from './services/registrationService.js';
import { castSecureVote, getElectionOverview } from './services/electionService.js';

const AdminDashboard = lazy(() => import('./components/AdminDashboard.jsx'));
const OtpVerificationModule = lazy(() => import('./components/OtpVerificationModule.jsx'));
const PhotoCaptureModule = lazy(() => import('./components/PhotoCaptureModule.jsx'));

const generateVoterId = () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let prefix = '';

    for (let index = 0; index < 3; index += 1) {
        prefix += letters.charAt(Math.floor(Math.random() * letters.length));
    }

    const numbers = Math.floor(1000000 + Math.random() * 9000000);
    return `${prefix}${numbers}`;
};

const generateAadhaar = () => Math.floor(100000000000 + Math.random() * 900000000000).toString();
const generatePhone = () => `9${Math.floor(100000000 + Math.random() * 900000000)}`;

const App = () => {
    const emptyRegData = {
        name: '',
        address: '',
        phone: '',
        aadhar: '',
        voterId: ''
    };
    const emptyVerifiedProfile = {
        name: '',
        address: '',
        maskedPhone: '',
        maskedAadhar: '',
        voterId: '',
        hasFaceEnrollment: false,
    };
    const [currentView, setCurrentView] = useState(AppView.LANDING);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    // Registration State
    const [regStep, setRegStep] = useState(1); // 1: Details, 2: Success
    const [regData, setRegData] = useState(emptyRegData);
    const [verifiedProfile, setVerifiedProfile] = useState(emptyVerifiedProfile);
    const [registrationMode, setRegistrationMode] = useState('verified');
    const [regErrors, setRegErrors] = useState({});
    const [isRegistrationProcessing, setIsRegistrationProcessing] = useState(false);
    const [registrationStatus, setRegistrationStatus] = useState({
        type: 'idle',
        message: '',
    });
    // Voting State
    const [voterStep, setVoterStep] = useState(0);
    const [selectedCandidate, setSelectedCandidate] = useState(null);
    const [voted, setVoted] = useState(false);
    const [registrationSessionToken, setRegistrationSessionToken] = useState(null);
    const [otpVerificationId, setOtpVerificationId] = useState(null);
    const [photoCaptureId, setPhotoCaptureId] = useState(null);
    const [faceVerificationId, setFaceVerificationId] = useState(null);
    const [voteReceiptId, setVoteReceiptId] = useState('');
    const [voteStatus, setVoteStatus] = useState({
        type: 'idle',
        message: '',
    });
    const [isCastingVote, setIsCastingVote] = useState(false);
    const [candidates, setCandidates] = useState(INITIAL_CANDIDATES);
    // Support AI State
    const [supportChat, setSupportChat] = useState([]);
    const [supportQuery, setSupportQuery] = useState('');
    const [isAsking, setIsAsking] = useState(false);
    const [isListening, setIsListening] = useState(false);
    const [speakingIndex, setSpeakingIndex] = useState(null);
    const [supportStatusMessage, setSupportStatusMessage] = useState('');
    const [isVoiceSupported, setIsVoiceSupported] = useState(false);
    // Recognition Ref
    const recognitionRef = useRef(null);
    const isRegistrationComplete = regStep === 2;
    const loadElectionOverview = async () => {
        try {
            const overview = await getElectionOverview();
            if (Array.isArray(overview?.candidates)) {
                setCandidates(overview.candidates);
            }
        }
        catch (error) {
            console.error('Failed to load election overview:', error);
        }
    };

    useEffect(() => {
        void loadElectionOverview();
    }, []);
    // Speech Recognition Setup
    useEffect(() => {
        const speechWindow = window;
        const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
        if (SpeechRecognition) {
            setIsVoiceSupported(true);
            recognitionRef.current = new SpeechRecognition();
            recognitionRef.current.continuous = false;
            recognitionRef.current.interimResults = false;
            recognitionRef.current.lang = 'en-US';
            recognitionRef.current.onresult = (event) => {
                const transcript = event.results[0][0].transcript;
                setSupportQuery(transcript);
                setSupportStatusMessage('');
                setIsListening(false);
            };
            recognitionRef.current.onerror = (event) => {
                console.error('Speech recognition error', event.error);
                setSupportStatusMessage('Voice input failed. Please type your question instead.');
                setIsListening(false);
            };
            recognitionRef.current.onend = () => {
                setIsListening(false);
            };
            return () => {
                recognitionRef.current?.stop();
                recognitionRef.current = null;
            };
        }
        setIsVoiceSupported(false);
        recognitionRef.current = null;
        return undefined;
    }, []);
    const toggleListening = () => {
        if (!recognitionRef.current) {
            setSupportStatusMessage('Voice input is not supported in this browser.');
            return;
        }
        if (isListening) {
            recognitionRef.current?.stop();
        }
        else {
            try {
                setSupportQuery('');
                setSupportStatusMessage('');
                recognitionRef.current.start();
                setIsListening(true);
            }
            catch (error) {
                console.error('Unable to start speech recognition', error);
                setIsListening(false);
                setSupportStatusMessage('Unable to start voice input. Please type your question instead.');
            }
        }
    };
    const handleSupportSubmit = async (e) => {
        e.preventDefault();
        if (!supportQuery.trim())
            return;
        const query = supportQuery.trim();
        const messageId = Date.now();
        setSupportQuery('');
        setIsAsking(true);
        setSupportStatusMessage('');
        setSupportChat((prev) => [...prev, { id: messageId, q: query, a: '...' }]);
        try {
            const answer = await getVotingSupport(query);
            setSupportChat((prev) => prev.map((chat) => (chat.id === messageId
                ? { ...chat, a: answer }
                : chat)));
        }
        finally {
            setIsAsking(false);
        }
    };
    const speakText = (text, index) => {
        if (!('speechSynthesis' in window)) {
            setSupportStatusMessage('Text-to-speech is not supported in this browser.');
            return;
        }
        setSupportStatusMessage('');
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.onstart = () => setSpeakingIndex(index);
        utterance.onend = () => setSpeakingIndex(null);
        utterance.onerror = () => setSpeakingIndex(null);
        window.speechSynthesis.speak(utterance);
    };
    const stopSpeaking = () => {
        if (!('speechSynthesis' in window))
            return;
        window.speechSynthesis.cancel();
        setSpeakingIndex(null);
    };
    useEffect(() => {
        return () => {
            recognitionRef.current?.stop();
            if ('speechSynthesis' in window) {
                window.speechSynthesis.cancel();
            }
        };
    }, []);
    const clearVotingSession = () => {
        setVoterStep(0);
        setSelectedCandidate(null);
        setVoted(false);
        setRegistrationSessionToken(null);
        setOtpVerificationId(null);
        setPhotoCaptureId(null);
        setFaceVerificationId(null);
        setVoteReceiptId('');
        setVoteStatus({ type: 'idle', message: '' });
        setIsCastingVote(false);
    };

    const handleOtpVerificationSuccess = (verificationId) => {
        setOtpVerificationId(verificationId);
        setVoteStatus({
            type: 'success',
            message: 'OTP verified successfully. Continue to the face capture step.',
        });
        setVoterStep(1);
    };

    const persistPhotoCapture = async (capturePayload) => {
        if (!registrationSessionToken) {
            throw new Error('Registration session missing. Please verify your voter record again.');
        }

        try {
            const captureData = typeof capturePayload === 'string'
                ? { imageData: capturePayload, faceEmbedding: null, faceRecognitionMessage: '' }
                : {
                    imageData: capturePayload?.imageData || '',
                    faceEmbedding: capturePayload?.faceEmbedding || null,
                    faceRecognitionMessage: capturePayload?.faceRecognitionMessage || '',
                };

            const result = await storePhotoCaptureResult(
                regData.voterId.trim(),
                registrationSessionToken,
                captureData.imageData,
                captureData.faceEmbedding,
            );
            setPhotoCaptureId(result.captureId);
            setFaceVerificationId(result.faceVerificationId || null);
            const successMessage = result.faceRecognitionStatus === 'matched'
                ? 'Face verified and photo captured successfully. You can now cast your vote securely.'
                : result.faceRecognitionStatus === 'enrolled'
                    ? 'Face profile enrolled and photo captured successfully. Future verifications can use face recognition.'
                    : captureData.faceRecognitionMessage
                        ? `Photo captured successfully. ${captureData.faceRecognitionMessage}`
                        : 'Photo captured successfully. You can now cast your vote securely.';
            setVoteStatus({
                type: 'success',
                message: successMessage,
            });
            setVoterStep(2);
            return result.captureId;
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Photo capture could not be saved securely.';
            setVoteStatus({ type: 'error', message });
            throw error;
        }
    };
    const updateRegField = (field, value) => {
        setRegData(prev => ({ ...prev, [field]: value }));
        setRegErrors(prev => ({ ...prev, [field]: undefined }));
        setRegistrationStatus({ type: 'idle', message: '' });
    };
    const handleGenerateVoterId = () => {
        updateRegField('voterId', generateVoterId());
    };
    const handleGenerateAadhaar = () => {
        updateRegField('aadhar', generateAadhaar());
    };
    const handleGeneratePhone = () => {
        updateRegField('phone', generatePhone());
    };
    const processRegistrationRecord = async () => {
        const voterId = regData.voterId.trim().toUpperCase();
        const phone = String(regData.phone || '').replace(/\D/g, '');
        const aadhar = regData.aadhar.replace(/\D/g, '');
        const lookupErrors = {};
        if (!voterId)
            lookupErrors.voterId = 'Voter ID number is required.';
        if (!phone)
            lookupErrors.phone = 'Phone number is required.';
        if (!aadhar)
            lookupErrors.aadhar = 'Aadhar number is required.';
        if (Object.keys(lookupErrors).length > 0) {
            setRegErrors(prev => ({ ...prev, ...lookupErrors }));
            return null;
        }
        setIsRegistrationProcessing(true);
        setRegistrationStatus({ type: 'idle', message: '' });
        try {
            const response = await processRegistrationRecordRequest({
                ...regData,
                phone,
                voterId,
                aadhar,
            });
            setRegData(prev => ({
                ...prev,
                name: response.record.name,
                address: response.record.address,
                voterId: response.record.voterId,
            }));
            setVerifiedProfile({
                name: response.record.name,
                address: response.record.address,
                maskedPhone: response.record.maskedPhone || `******${phone.slice(-4)}`,
                maskedAadhar: response.record.maskedAadhar || `********${aadhar.slice(-4)}`,
                voterId: response.record.voterId,
                hasFaceEnrollment: Boolean(response.record.hasFaceEnrollment),
            });
            setRegistrationMode(response.mode || 'verified');
            setRegistrationSessionToken(response.sessionToken);
            setOtpVerificationId(null);
            setPhotoCaptureId(null);
            setFaceVerificationId(null);
            setVoteReceiptId('');
            setVoteStatus({ type: 'idle', message: '' });
            setRegErrors({});
            setRegistrationStatus({
                type: 'success',
                message: response.mode === 'created'
                    ? 'Your voter details were saved successfully. Continue to OTP verification.'
                    : 'Voter record verified successfully.',
            });
            return response.record;
        }
        catch (error) {
            setVerifiedProfile(emptyVerifiedProfile);
            setRegistrationMode('verified');
            setRegistrationSessionToken(null);
            setOtpVerificationId(null);
            setPhotoCaptureId(null);
            setFaceVerificationId(null);
            setRegistrationStatus({
                type: 'error',
                message: error instanceof Error ? error.message : 'Registration processing failed.',
            });
            return null;
        }
        finally {
            setIsRegistrationProcessing(false);
        }
    };
    const validateRegistration = () => {
        const errors = {};
        const phoneClean = String(regData.phone || '').replace(/\D/g, '');
        if (phoneClean.length !== 10) {
            errors.phone = "The phone number must be 10 numbers.";
        }
        const aadharClean = String(regData.aadhar || '').replace(/\D/g, '');
        if (aadharClean.length !== 12) {
            errors.aadhar = "Aadhar number must be exactly 12 digits.";
        }
        const voterIdRegex = /^[A-Z]{3}[0-9]{7}$/;
        if (!voterIdRegex.test(String(regData.voterId || ''))) {
            errors.voterId = 'Voter ID must contain 3 letters followed by 7 digits.';
        }
        if (!String(regData.name || '').trim())
            errors.name = "Full Name is required.";
        if (!String(regData.address || '').trim())
            errors.address = "Address is required.";
        setRegErrors(errors);
        return Object.keys(errors).length === 0;
    };
    const handleRegSubmit = async (e) => {
        e.preventDefault();
        if (!validateRegistration()) {
            return;
        }
        const resolvedRecord = await processRegistrationRecord();
        if (resolvedRecord) {
            setRegStep(2);
        }
    };
    const beginFreshRegistration = () => {
        setCurrentView(AppView.REGISTRATION);
        setRegStep(1);
        setRegData(emptyRegData);
        setVerifiedProfile(emptyVerifiedProfile);
        setRegistrationMode('verified');
        setRegErrors({});
        setRegistrationStatus({ type: 'idle', message: '' });
        clearVotingSession();
    };
    const openVotingPortal = (resetFlow = false) => {
        if (!isRegistrationComplete || !registrationSessionToken) {
            setCurrentView(AppView.REGISTRATION);
            setRegistrationStatus({
                type: 'error',
                message: 'Verify your voter record before accessing the secure voting portal.',
            });
            return;
        }
        if (resetFlow) {
            setVoterStep(0);
            setSelectedCandidate(null);
            setVoted(false);
            setOtpVerificationId(null);
            setPhotoCaptureId(null);
            setFaceVerificationId(null);
            setVoteReceiptId('');
            setVoteStatus({ type: 'idle', message: '' });
        }
        setCurrentView(AppView.VOTING);
    };
    const handleCastVote = async () => {
        if (!selectedCandidate) {
            setVoteStatus({ type: 'error', message: 'Select a candidate before casting your ballot.' });
            return;
        }
        if (!registrationSessionToken || !otpVerificationId || !photoCaptureId) {
            setVoteStatus({
                type: 'error',
                message: 'Complete OTP verification and photo capture before casting your ballot.',
            });
            return;
        }

        setIsCastingVote(true);
        setVoteStatus({ type: 'idle', message: '' });

        try {
            const result = await castSecureVote({
                voterId: regData.voterId.trim(),
                candidateId: selectedCandidate,
                sessionToken: registrationSessionToken,
            });
            setVoteReceiptId(result.receiptId);
            setVoted(true);
            setVoteStatus({
                type: 'success',
                message: `Vote recorded successfully with receipt ${result.receiptId}.`,
            });
            await loadElectionOverview();
        }
        catch (error) {
            setVoteStatus({
                type: 'error',
                message: error instanceof Error ? error.message : 'Vote casting failed.',
            });
        }
        finally {
            setIsCastingVote(false);
        }
    };
    const renderContent = () => {
        switch (currentView) {
            case AppView.LANDING:
                return (<div className="max-w-7xl mx-auto px-4 py-12 lg:py-24">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <div className="space-y-8 animate-in slide-in-from-left duration-700">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 border border-indigo-100 rounded-full text-indigo-700 font-bold text-sm tracking-wide">
                  <ShieldCheck size={16}/>
                  SECURED BY OTP + LIVE PHOTO
                </div>
                <h1 className="text-5xl lg:text-7xl font-extrabold text-slate-900 leading-tight">
                  The Future of <span className="text-indigo-600">Secure</span> Democracy.
                </h1>
                <p className="text-xl text-slate-500 leading-relaxed max-w-lg">
                  OTP verification and live voter photo capture ensure every vote is authentic, secure, and counted accurately. 
                </p>
                <div className="flex flex-col sm:flex-row gap-4">
                  <button onClick={beginFreshRegistration} className="px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold text-lg hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-xl shadow-indigo-100">
                    Get Started <ChevronRight size={20}/>
                  </button>
                  <button onClick={() => setCurrentView(AppView.ADMIN)} className="px-8 py-4 bg-white text-slate-700 border-2 border-slate-100 rounded-2xl font-bold text-lg hover:border-indigo-100 hover:text-indigo-600 transition-all flex items-center justify-center gap-2">
                    Monitoring <LayoutDashboard size={20}/>
                  </button>
                </div>
                <div className="pt-8 border-t border-slate-100 grid grid-cols-2 gap-8">
                  <div>
                    <h4 className="text-2xl font-bold text-slate-900">0%</h4>
                    <p className="text-slate-500 text-sm">Impersonation Rate</p>
                  </div>
                  <div>
                    <h4 className="text-2xl font-bold text-slate-900">100%</h4>
                    <p className="text-slate-500 text-sm">Audit Transparency</p>
                  </div>
                </div>
              </div>
              
              <div className="relative animate-in zoom-in duration-1000">
                <div className="absolute -top-10 -left-10 w-40 h-40 bg-indigo-500/10 rounded-full blur-3xl"></div>
                <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-blue-500/10 rounded-full blur-3xl"></div>
                <div className="relative bg-white p-8 rounded-[3rem] shadow-2xl shadow-indigo-100 border border-indigo-50">
                  <div className="grid grid-cols-2 gap-6">
                    <FeatureCard icon={<Phone className="text-indigo-500"/>} title="OTP Verification" desc="One-time password verification before ballot access"/>
                    <FeatureCard icon={<Lock className="text-green-500"/>} title="Encrypted Storage" desc="Blockchain-inspired vote records"/>
                    <FeatureCard icon={<Camera className="text-blue-500"/>} title="Photo Capture" desc="Simple camera capture with secure session confirmation"/>
                    <FeatureCard icon={<CheckCircle2 className="text-orange-500"/>} title="Instant Tally" desc="Automated real-time counting"/>
                  </div>
                  <div className="mt-8 p-6 bg-slate-900 rounded-3xl text-white">
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-bold text-indigo-400 uppercase tracking-widest">System Status</span>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                        <span className="text-xs font-medium">Operational</span>
                      </div>
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      "Smart Voting System provides a robust solution to the challenges of traditional voting through OTP verification and live photo capture."
                    </p>
                    <p className="mt-4 text-xs font-bold">- {SYSTEM_INFO.institution}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>);
            case AppView.REGISTRATION:
                return (<div className="max-w-2xl mx-auto px-4 py-12">
            <div className="bg-white rounded-[2.5rem] shadow-xl border border-slate-100 overflow-hidden">
              <div className="bg-indigo-600 p-10 text-white text-center">
                <h2 className="text-3xl font-black mb-2">Voter Registration</h2>
                <p className="text-indigo-100 opacity-80">Join the secure digital voting network</p>
                
                <div className="flex justify-center gap-2 mt-6">
                  {[1, 2].map(s => (<div key={s} className={`h-1.5 w-12 rounded-full transition-all duration-500 ${regStep >= s ? 'bg-white' : 'bg-indigo-400'}`}/>))}
                </div>
              </div>

              <div className="p-10">
                {regStep === 1 && (<form onSubmit={handleRegSubmit} className="space-y-6 animate-in slide-in-from-bottom-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-sm font-bold text-slate-600 flex items-center gap-2">
                          <User size={16}/> Full Name
                        </label>
                        <input type="text" value={regData.name} onChange={e => updateRegField('name', e.target.value)} className={`w-full px-5 py-3 rounded-xl bg-slate-50 border ${regErrors.name ? 'border-red-500' : 'border-slate-200'} focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 outline-none transition-all`} placeholder="John Doe"/>
                        {regErrors.name && <p className="text-xs text-red-500 font-bold flex items-center gap-1"><AlertCircle size={12}/> {regErrors.name}</p>}
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <label className="text-sm font-bold text-slate-600 flex items-center gap-2">
                            <Phone size={16}/> Phone Number
                          </label>
                          <button type="button" onClick={handleGeneratePhone} className="text-xs font-bold uppercase tracking-wide text-indigo-600 hover:text-indigo-700 transition-colors">
                            Generate Phone
                          </button>
                        </div>
                        <input type="tel" maxLength={10} value={regData.phone} onChange={e => updateRegField('phone', e.target.value.replace(/\D/g, ''))} className={`w-full px-5 py-3 rounded-xl bg-slate-50 border ${regErrors.phone ? 'border-red-500' : 'border-slate-200'} focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 outline-none transition-all`} placeholder="10 digits only"/>
                        <p className="text-xs text-slate-400">For demo use, generate an Indian-format mobile number that starts with `9`.</p>
                        {regErrors.phone && <p className="text-xs text-red-500 font-bold flex items-center gap-1"><AlertCircle size={12}/> {regErrors.phone}</p>}
                      </div>
                      <div className="md:col-span-2 space-y-2">
                        <label className="text-sm font-bold text-slate-600 flex items-center gap-2">
                          <MapPin size={16}/> Residential Address
                        </label>
                        <textarea rows={2} value={regData.address} onChange={e => updateRegField('address', e.target.value)} className={`w-full px-5 py-3 rounded-xl bg-slate-50 border ${regErrors.address ? 'border-red-500' : 'border-slate-200'} focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 outline-none transition-all`} placeholder="House No, Street, City, State, PIN"/>
                        {regErrors.address && <p className="text-xs text-red-500 font-bold flex items-center gap-1"><AlertCircle size={12}/> {regErrors.address}</p>}
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <label className="text-sm font-bold text-slate-600 flex items-center gap-2">
                            <CreditCard size={16}/> Aadhar Number
                          </label>
                          <button type="button" onClick={handleGenerateAadhaar} className="text-xs font-bold uppercase tracking-wide text-indigo-600 hover:text-indigo-700 transition-colors">
                            Generate Aadhaar
                          </button>
                        </div>
                        <input maxLength={12} type="text" value={regData.aadhar} onChange={e => updateRegField('aadhar', e.target.value.replace(/\D/g, ''))} className={`w-full px-5 py-3 rounded-xl bg-slate-50 border ${regErrors.aadhar ? 'border-red-500' : 'border-slate-200'} focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 outline-none transition-all`} placeholder="12 digits only"/>
                        <p className="text-xs text-slate-400">For demo use, you can generate a random 12-digit Aadhaar-format value instantly.</p>
                        {regErrors.aadhar && <p className="text-xs text-red-500 font-bold flex items-center gap-1"><AlertCircle size={12}/> {regErrors.aadhar}</p>}
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <label className="text-sm font-bold text-slate-600 flex items-center gap-2">
                            <Hash size={16}/> Voter ID Number
                          </label>
                          <button type="button" onClick={handleGenerateVoterId} className="text-xs font-bold uppercase tracking-wide text-indigo-600 hover:text-indigo-700 transition-colors">
                            Generate ID
                          </button>
                        </div>
                        <input type="text" maxLength={10} value={regData.voterId} onChange={e => updateRegField('voterId', e.target.value.toUpperCase())} className={`w-full px-5 py-3 rounded-xl bg-slate-50 border ${regErrors.voterId ? 'border-red-500' : 'border-slate-200'} focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 outline-none transition-all`} placeholder="ABC1234567"/>
                        <p className="text-xs text-slate-400">Use your existing voter ID, or generate a new one in the `AAA1234567` format.</p>
                        {regErrors.voterId && <p className="text-xs text-red-500 font-bold flex items-center gap-1"><AlertCircle size={12}/> {regErrors.voterId}</p>}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-slate-100 bg-slate-50 px-5 py-4 text-sm text-slate-600">
                      Enter the voter details and continue. SmartVote will validate and securely process the record automatically before verification.
                    </div>
                    {registrationStatus.type !== 'idle' && (<div className={`rounded-xl px-4 py-3 text-sm font-medium ${registrationStatus.type === 'success'
                                ? 'bg-green-50 text-green-700 border border-green-200'
                                : 'bg-red-50 text-red-700 border border-red-200'}`}>
                        {registrationStatus.message}
                      </div>)}
                    <button type="submit" disabled={isRegistrationProcessing} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold text-lg hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-xl shadow-indigo-100 mt-4">
                      {isRegistrationProcessing ? 'Verifying Voter Record...' : 'Verify Voter Record'} <ArrowRight size={20}/>
                    </button>
                  </form>)}

                {regStep === 2 && (<div className="text-center space-y-8 animate-in zoom-in duration-500">
                    <div className="inline-flex p-6 bg-green-100 text-green-600 rounded-full mb-4">
                      <CheckCircle2 size={72}/>
                    </div>
                    <div>
                      <h3 className="text-3xl font-black text-slate-900">{registrationMode === 'created' ? 'Voter Record Created' : 'Voter Record Verified'}</h3>
                      <p className="text-slate-500 mt-2">Welcome, {verifiedProfile.name || regData.name}. You can now continue to OTP verification.</p>
                    </div>
                    <div className="p-6 bg-slate-50 rounded-3xl border border-slate-100 text-left space-y-2">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Verified Voter Profile</p>
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-slate-700">ID: {verifiedProfile.voterId || regData.voterId}</span>
                        <span className="text-xs px-2 py-1 bg-green-100 text-green-700 rounded-lg font-bold">VERIFIED</span>
                      </div>
                      <p className="text-sm text-slate-600">Name: <span className="font-semibold">{verifiedProfile.name || regData.name}</span></p>
                      <p className="text-sm text-slate-600">Phone: <span className="font-semibold">{verifiedProfile.maskedPhone || `******${String(regData.phone || '').slice(-4)}`}</span></p>
                      <p className="text-sm text-slate-600">Aadhar: <span className="font-semibold">{verifiedProfile.maskedAadhar || `********${String(regData.aadhar || '').slice(-4)}`}</span></p>
                      <p className="text-sm text-slate-600">Face Profile: <span className="font-semibold">{verifiedProfile.hasFaceEnrollment ? 'Already enrolled' : 'Will be enrolled on first face capture'}</span></p>
                      <p className="text-sm text-slate-500">Authentication will continue using OTP verification and face capture.</p>
                    </div>
                    <button onClick={() => openVotingPortal(true)} className="w-full py-5 bg-slate-900 text-white rounded-2xl font-bold text-xl hover:bg-slate-800 transition-all flex items-center justify-center gap-3">
                      Proceed to Voting Portal <ChevronRight />
                    </button>
                  </div>)}
              </div>
            </div>
          </div>);
            case AppView.VOTING:
                if (!isRegistrationComplete) {
                    return (<div className="max-w-2xl mx-auto px-4 py-12">
              <div className="bg-white rounded-[2.5rem] shadow-xl border border-slate-100 p-10 text-center space-y-6">
                <div className="inline-flex p-5 bg-amber-100 text-amber-600 rounded-3xl">
                  <AlertCircle size={48}/>
                </div>
                <div className="space-y-2">
                  <h2 className="text-3xl font-black text-slate-900">Registration Required</h2>
                  <p className="text-slate-500">
                    Verify your voter record before entering the secure voting portal.
                  </p>
                </div>
                <button onClick={beginFreshRegistration} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold text-lg hover:bg-indigo-700 transition-all">
                  Go To Registration
                </button>
              </div>
            </div>);
                }
                return (<div className="max-w-4xl mx-auto px-4 py-12">
            {!voted ? (<div className="space-y-12">
                <div className="text-center space-y-4">
                  <h2 className="text-4xl font-extrabold text-slate-900">Voter Portal</h2>
                  <p className="text-slate-500">Secure OTP verification, face-aware photo capture, and backend-confirmed vote casting</p>
                  
                  <div className="flex items-center justify-center gap-4 mt-8">
                    {[0, 1, 2].map((step) => (<div key={step} className="flex items-center">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold transition-all ${voterStep >= step ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-500'}`}>
                          {voterStep > step ? <CheckCircle2 size={20}/> : step + 1}
                        </div>
                        {step < 2 && (<div className={`w-16 h-1 bg-slate-200 ml-4 ${voterStep > step ? 'bg-indigo-600' : ''}`}/>)}
                      </div>))}
                  </div>
                </div>

                {voteStatus.type !== 'idle' && (<div className={`rounded-2xl px-5 py-4 text-sm font-medium ${voteStatus.type === 'success'
                                ? 'bg-green-50 text-green-700 border border-green-200'
                                : 'bg-red-50 text-red-700 border border-red-200'}`}>
                    {voteStatus.message}
                  </div>)}

                <div className="min-h-[400px]">
                  {voterStep === 0 && (<div className="animate-in fade-in slide-in-from-bottom-8 duration-500">
                      <Suspense fallback={<PanelLoader title="Loading OTP verification" description="Preparing the secure phone verification step."/>}>
                        <OtpVerificationModule
                            voterId={regData.voterId.trim()}
                            sessionToken={registrationSessionToken}
                            maskedPhone={verifiedProfile.maskedPhone || `******${String(regData.phone || '').slice(-4)}`}
                            onSuccess={handleOtpVerificationSuccess}
                        />
                      </Suspense>
                    </div>)}
                  {voterStep === 1 && (<div className="animate-in fade-in slide-in-from-bottom-8 duration-500">
                      <Suspense fallback={<PanelLoader title="Loading face capture" description="Preparing the secure camera and face-recognition step."/>}>
                        <PhotoCaptureModule onSuccess={persistPhotoCapture}/>
                      </Suspense>
                    </div>)}
                  {voterStep === 2 && (<div className="animate-in fade-in slide-in-from-bottom-8 duration-500 space-y-8">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {candidates.map((c) => (<div key={c.id} onClick={() => {
                                    setSelectedCandidate(c.id);
                                    if (voteStatus.type !== 'idle') {
                                        setVoteStatus({ type: 'idle', message: '' });
                                    }
                                }} className={`p-6 rounded-3xl border-2 transition-all cursor-pointer group flex items-center gap-6 ${selectedCandidate === c.id
                                    ? 'bg-indigo-50 border-indigo-600 ring-4 ring-indigo-50'
                                    : 'bg-white border-slate-100 hover:border-indigo-200'}`}>
                            <img src={c.image} alt={c.name} className="w-20 h-20 rounded-2xl object-cover shadow-md"/>
                            <div className="flex-1">
                              <h4 className="text-xl font-bold text-slate-900">{c.name}</h4>
                              <p className="text-indigo-600 font-semibold text-sm">{c.party}</p>
                              <p className="text-xs text-slate-400 mt-1">{c.votes} votes recorded</p>
                            </div>
                            <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${selectedCandidate === c.id ? 'bg-indigo-600 border-indigo-600' : 'border-slate-300'}`}>
                              {selectedCandidate === c.id && <div className="w-2 h-2 bg-white rounded-full"></div>}
                            </div>
                          </div>))}
                      </div>
                      
                      <button disabled={!selectedCandidate || isCastingVote} onClick={() => void handleCastVote()} className="w-full py-5 bg-indigo-600 text-white rounded-2xl font-bold text-xl hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-all shadow-xl shadow-indigo-100 flex items-center justify-center gap-3">
                        {isCastingVote ? 'Securing Vote...' : 'Confirm Selection & Secure Cast'} <ArrowRight />
                      </button>
                    </div>)}
                </div>
              </div>) : (<div className="max-w-md mx-auto text-center py-20 space-y-6 animate-in zoom-in duration-500">
                <div className="inline-block p-6 bg-green-100 text-green-600 rounded-full mb-4">
                  <CheckCircle2 size={80}/>
                </div>
                <h2 className="text-4xl font-extrabold text-slate-900">Vote Cast Successfully</h2>
                <p className="text-lg text-slate-500">
                  Your identity has been verified through OTP confirmation and live photo capture, with face recognition applied whenever local model files are available, and your vote has been encrypted and stored securely.
                </p>
                {voteReceiptId && (<p className="text-xs text-slate-500">
                    Receipt ID: <span className="font-bold text-slate-700">{voteReceiptId}</span>
                  </p>)}
                {(otpVerificationId && photoCaptureId) && (<p className="text-xs text-slate-400">
                    OTP verification, face-aware photo capture, and session receipts were recorded securely before ballot access.
                  </p>)}
                {faceVerificationId && (<p className="text-xs text-slate-400">
                    Face verification receipt: <span className="font-semibold">{faceVerificationId}</span>
                  </p>)}
                <div className="pt-8">
                  <button onClick={() => {
                            clearVotingSession();
                            setCurrentView(AppView.LANDING);
                        }} className="px-8 py-3 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 transition-all">
                    Return to Home
                  </button>
                </div>
              </div>)}
          </div>);
            case AppView.ADMIN:
                return (<div className="max-w-7xl mx-auto px-4 py-12">
             <Suspense fallback={<PanelLoader title="Loading monitoring dashboard" description="Fetching live tally and audit telemetry."/>}>
               <AdminDashboard />
             </Suspense>
          </div>);
            case AppView.SUPPORT:
                return (<div className="max-w-3xl mx-auto px-4 py-12">
            <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden flex flex-col min-h-[600px]">
              <div className="p-6 bg-indigo-600 text-white flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="p-2 bg-white/10 rounded-xl">
                    <HelpCircle />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold">SmartVote AI Support</h3>
                    <p className="text-indigo-100 text-sm">Ask about OTP verification, photo capture, or system security</p>
                  </div>
                </div>
                {speakingIndex !== null && (<button onClick={stopSpeaking} className="p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-all">
                    <VolumeX size={20}/>
                  </button>)}
              </div>

              <div className="flex-1 p-6 overflow-y-auto space-y-6 max-h-[450px]">
                {supportChat.length === 0 && (<div className="text-center py-12 space-y-4">
                    <MessageSquare size={48} className="mx-auto text-slate-200"/>
                    <p className="text-slate-400">Hello! I am the SmartVote assistant. How can I help you today?</p>
                  </div>)}
                {supportChat.map((chat, i) => (<div key={chat.id} className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
                    <div className="flex justify-end">
                      <div className="bg-slate-100 px-4 py-2 rounded-2xl rounded-tr-none text-slate-700 max-w-[80%] font-medium">
                        {chat.q}
                      </div>
                    </div>
                    <div className="flex justify-start items-start gap-2">
                      <div className="bg-indigo-50 px-4 py-2 rounded-2xl rounded-tl-none text-slate-800 max-w-[80%] border border-indigo-100 relative group">
                        {chat.a === '...' ? (<div className="flex gap-1">
                            <div className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce"></div>
                            <div className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-.3s]"></div>
                            <div className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-.5s]"></div>
                          </div>) : chat.a}
                      </div>
                      {chat.a !== '...' && (<button onClick={() => speakingIndex === i ? stopSpeaking() : speakText(chat.a, i)} className={`mt-1 p-2 rounded-full transition-all ${speakingIndex === i ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-indigo-600'}`}>
                          {speakingIndex === i ? <Pause size={14}/> : <Volume2 size={14}/>}
                        </button>)}
                    </div>
                  </div>))}
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100">
                {isListening && (<div className="mb-4 flex items-center justify-center gap-3 text-indigo-600 font-bold animate-pulse">
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4].map(i => (<div key={i} className="w-1 h-4 bg-indigo-600 rounded-full animate-[voice-bar_0.5s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.1}s` }}></div>))}
                    </div>
                    <span>Listening for your query...</span>
                  </div>)}
                <form onSubmit={handleSupportSubmit} className="flex gap-3">
                  <div className="relative flex-1">
                    <input type="text" value={supportQuery} onChange={(e) => {
                        setSupportQuery(e.target.value);
                        if (supportStatusMessage) {
                            setSupportStatusMessage('');
                        }
                    }} placeholder={isListening ? "Say something..." : "How does OTP verification work?"} className={`w-full px-5 py-3 rounded-2xl border-none focus:ring-2 focus:ring-indigo-500 shadow-sm outline-none transition-all ${isListening ? 'bg-indigo-50 placeholder-indigo-300' : 'bg-white'}`}/>
                    <button type="button" onClick={toggleListening} disabled={!isVoiceSupported} title={isVoiceSupported ? 'Use voice input' : 'Voice input is not supported in this browser'} className={`absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-xl transition-all ${!isVoiceSupported
                        ? 'text-slate-300 cursor-not-allowed'
                        : isListening
                            ? 'bg-red-500 text-white shadow-lg shadow-red-200'
                            : 'text-slate-400 hover:text-indigo-600'}`}>
                      {isListening ? <MicOff size={20}/> : <Mic size={20}/>}
                    </button>
                  </div>
                  <button disabled={isAsking || !supportQuery.trim()} className="px-6 py-3 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 disabled:opacity-50 transition-all flex items-center gap-2">
                    <span>Ask</span>
                    <ArrowRight size={18}/>
                  </button>
                </form>
                {supportStatusMessage && (<p className="mt-3 text-sm text-amber-600 font-medium">
                    {supportStatusMessage}
                  </p>)}
              </div>
            </div>
          </div>);
            default:
                return null;
        }
    };
    return (<div className="min-h-screen">
      <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-20">
            <div className="flex items-center gap-2.5 cursor-pointer group" onClick={() => setCurrentView(AppView.LANDING)}>
              <div className="p-2 bg-indigo-600 rounded-xl group-hover:rotate-12 transition-transform shadow-lg shadow-indigo-100">
                <VoteIcon className="text-white" size={24}/>
              </div>
              <span className="text-2xl font-black text-slate-900 tracking-tight">Smart<span className="text-indigo-600">Vote</span></span>
            </div>

            <div className="hidden md:flex items-center gap-8">
              <NavLink label="Home" active={currentView === AppView.LANDING} onClick={() => setCurrentView(AppView.LANDING)}/>
              <NavLink label="Register" active={currentView === AppView.REGISTRATION} onClick={beginFreshRegistration}/>
              <NavLink label="Vote Portal" active={currentView === AppView.VOTING} onClick={() => openVotingPortal()}/>
              <NavLink label="Monitoring" active={currentView === AppView.ADMIN} onClick={() => setCurrentView(AppView.ADMIN)}/>
              <NavLink label="Support AI" active={currentView === AppView.SUPPORT} onClick={() => setCurrentView(AppView.SUPPORT)}/>
              <button onClick={() => {
            beginFreshRegistration();
        }} className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100">
                Register Now
              </button>
            </div>

            <div className="md:hidden">
              <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="p-2 text-slate-600">
                {isMenuOpen ? <X size={28}/> : <Menu size={28}/>}
              </button>
            </div>
          </div>
        </div>

        {isMenuOpen && (<div className="md:hidden bg-white border-b border-slate-100 py-4 px-4 space-y-2 animate-in slide-in-from-top duration-300">
            <MobileNavLink label="Home" onClick={() => { setCurrentView(AppView.LANDING); setIsMenuOpen(false); }}/>
            <MobileNavLink label="Register" onClick={() => { beginFreshRegistration(); setIsMenuOpen(false); }}/>
            <MobileNavLink label="Vote Portal" onClick={() => { openVotingPortal(); setIsMenuOpen(false); }}/>
            <MobileNavLink label="Monitoring" onClick={() => { setCurrentView(AppView.ADMIN); setIsMenuOpen(false); }}/>
            <MobileNavLink label="Support AI" onClick={() => { setCurrentView(AppView.SUPPORT); setIsMenuOpen(false); }}/>
          </div>)}
      </nav>

      <main>
        {renderContent()}
      </main>

      <footer className="bg-slate-900 text-white py-16 mt-20">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid md:grid-cols-3 gap-12 border-b border-slate-800 pb-12">
            <div className="space-y-6">
               <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-600 rounded-xl">
                  <VoteIcon size={24}/>
                </div>
                <span className="text-2xl font-black tracking-tight">SmartVote</span>
              </div>
              <p className="text-slate-400 leading-relaxed max-w-sm">
                Empowering democracies with secure OTP verification, live photo capture, and automated tallying systems.
              </p>
            </div>
            <div className="space-y-6">
              <h5 className="font-bold text-lg">System Developers</h5>
              <ul className="space-y-3 text-slate-400 text-sm font-medium">
                {SYSTEM_INFO.team.map((name, i) => <li key={i}>{name}</li>)}
              </ul>
            </div>
            <div className="space-y-6">
              <h5 className="font-bold text-lg">Academic Context</h5>
              <p className="text-slate-400 text-sm leading-relaxed">
                Project Proposal Submitted for Bachelor of Engineering in Computer Science and Engineering.<br />
                <strong>{SYSTEM_INFO.institution}</strong><br />
                Under Guidance of: {SYSTEM_INFO.guide}
              </p>
            </div>
          </div>
          <div className="pt-8 flex flex-col md:flex-row justify-between items-center gap-4 text-slate-500 text-xs font-bold uppercase tracking-widest">
            <p>&copy; 2022-2026 Academic Year | Smart Voting System</p>
            <div className="flex gap-8">
              <a href="#" className="hover:text-indigo-400">Privacy Policy</a>
              <a href="#" className="hover:text-indigo-400">System Logs</a>
              <a href="#" className="hover:text-indigo-400">Audit Reports</a>
            </div>
          </div>
        </div>
      </footer>

      <style>{`
        @keyframes voice-bar {
          0%, 100% { height: 4px; }
          50% { height: 16px; }
        }
      `}</style>
    </div>);
};
const FeatureCard = ({ icon, title, desc }) => (<div className="p-6 bg-slate-50 rounded-3xl border border-slate-100 hover:border-indigo-100 transition-all hover:shadow-xl hover:shadow-indigo-50/50">
    <div className="mb-4 inline-block p-3 bg-white rounded-2xl shadow-sm border border-slate-100">
      {React.cloneElement(icon, { size: 24 })}
    </div>
    <h4 className="font-bold text-slate-900 mb-1">{title}</h4>
    <p className="text-xs text-slate-500 leading-relaxed font-medium">{desc}</p>
  </div>);
const NavLink = ({ label, active = false, onClick }) => (<button onClick={onClick} className={`font-bold text-sm uppercase tracking-widest transition-colors ${active ? 'text-indigo-600' : 'text-slate-500 hover:text-indigo-600'}`}>
    {label}
  </button>);
const MobileNavLink = ({ label, onClick }) => (<button onClick={onClick} className="w-full text-left px-4 py-3 rounded-xl hover:bg-slate-50 font-bold text-slate-700">
    {label}
  </button>);
const PanelLoader = ({ title, description }) => (<div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-8 text-center space-y-4">
    <div className="mx-auto h-12 w-12 rounded-full border-4 border-slate-200 border-t-indigo-600 animate-spin"></div>
    <div className="space-y-1">
      <h3 className="text-lg font-bold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-500">{description}</p>
    </div>
  </div>);
export default App;
