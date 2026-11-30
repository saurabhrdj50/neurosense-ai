import React from 'react';
import { motion } from 'framer-motion';
import { Brain, LockKeyhole } from 'lucide-react';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Divider } from '@astryxdesign/core/Divider';
import BrainCanvas from './BrainCanvas';

const MotionVStack = motion.create(VStack);
const EASE = [0.16, 1, 0.3, 1];

const COPY = {
  login: {
    eyebrow: 'Investigational · Research use',
    title: 'A quieter way to review cognitive evidence.',
    body: 'MRI attributions, cognitive screening, speech markers, and clinical risk — assembled for review, never presented without a clinician in the loop.',
  },
  register: {
    eyebrow: 'Clinician access · Research use',
    title: 'Build a clearer review, one case at a time.',
    body: 'Create a role-scoped account to assemble multimodal evidence into a reviewable dossier. Decision support only — never a substitute for clinical judgment.',
  },
};

const SIGNALS = ['MRI attribution', 'Cognitive battery', 'Speech biomarkers'];

function CoverEnter({ children, reduced, delay = 0, y = 12, className = '' }) {
  return (
    <MotionVStack
      gap={0}
      className={className}
      initial={reduced ? false : { opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.55, delay: reduced ? 0 : delay, ease: EASE }}
    >
      {children}
    </MotionVStack>
  );
}

export default function AuthVisualPanel({ mode = 'login', reduced = false, onHome }) {
  const copy = COPY[mode] || COPY.login;

  return (
    <MotionVStack
      as="section"
      gap={0}
      className="auth-cover relative hidden flex-col justify-between overflow-hidden border-r border-border bg-primary px-12 py-16 text-primary-foreground lg:flex lg:w-1/2 xl:px-16"
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduced ? 0 : 0.6, ease: EASE }}
    >
      {/* Depth layers: quiet wash, fine grid, and the public 3D brain assets. */}
      <VStack as="div" gap={0} aria-hidden="true" className="auth-cover-wash absolute inset-0" />
      <VStack as="div" gap={0} aria-hidden="true" className="grid-pattern absolute inset-0 opacity-20" />
      <img
        src="/images/brain_hero_bg.png"
        alt=""
        aria-hidden="true"
        className="auth-brain-bg"
      />
      {!reduced && (
        <iframe
          src="/videos/brain_network_animation.html"
          title="Animated neural network"
          aria-hidden="true"
          tabIndex={-1}
          className="auth-network"
          sandbox="allow-scripts"
        />
      )}
      <BrainCanvas />
      <img
        src="/images/mri_3d_brain_scan.png"
        alt=""
        aria-hidden="true"
        className="auth-brain-scan"
      />
      <img
        src="/images/neon_brain_hero.png"
        alt=""
        aria-hidden="true"
        className="auth-brain-neon"
      />
      <VStack as="div" gap={0} aria-hidden="true" className="auth-cover-scrim absolute inset-0" />

      <CoverEnter reduced={reduced} delay={0.05}>
        <HStack
          gap={3}
          vAlign="center"
          className="cursor-pointer"
          onClick={onHome}
        >
          <VStack
            gap={0}
            className="h-12 w-12 items-center justify-center border border-primary-foreground/25"
          >
            <Brain size={26} aria-hidden="true" />
          </VStack>
          <VStack gap={0}>
            <Heading level={1} className="font-editorial text-2xl tracking-tight text-primary-foreground">
              NeuroSense AI
            </Heading>
            <Text type="label" className="font-mono uppercase tracking-widest opacity-60">
              Clinical Decision Support
            </Text>
          </VStack>
        </HStack>
      </CoverEnter>

      <CoverEnter reduced={reduced} delay={0.12} y={16} className="my-auto">
        <VStack gap={6} maxWidth={460}>
          <HStack gap={2} vAlign="center">
            <VStack as="div" gap={0} className="auth-signal-dot h-1.5 w-1.5" />
            <Text type="label" className="font-mono uppercase tracking-widest opacity-70">
              Multimodal engine · live
            </Text>
          </HStack>

          <VStack gap={4}>
            <Text type="label" className="font-mono uppercase tracking-widest opacity-60">
              {copy.eyebrow}
            </Text>
            <Divider className="w-10 border-primary-foreground/40" />
            <Heading
              level={2}
              className="font-editorial text-4xl leading-tight text-primary-foreground xl:text-5xl"
              textWrap="balance"
            >
              {copy.title}
            </Heading>
            <Text type="body" className="max-w-md leading-relaxed opacity-75">
              {copy.body}
            </Text>
          </VStack>

          <VStack gap={3}>
            {SIGNALS.map((item) => (
              <HStack key={item} gap={3} vAlign="center">
                <VStack gap={0} className="h-px w-6 bg-primary-foreground opacity-40" />
                <Text type="label" weight="semibold" className="font-mono uppercase tracking-widest opacity-75">
                  {item}
                </Text>
              </HStack>
            ))}
          </VStack>
        </VStack>
      </CoverEnter>

      <CoverEnter reduced={reduced} delay={0.2}>
        <VStack gap={4}>
          <Divider className="border-primary-foreground/20" />
          <HStack gap={3} vAlign="center">
            <LockKeyhole size={15} aria-hidden="true" />
            <Text type="supporting" className="opacity-75">
              Signed sessions · Role-scoped access · Audit trail
            </Text>
          </HStack>
        </VStack>
      </CoverEnter>
    </MotionVStack>
  );
}
