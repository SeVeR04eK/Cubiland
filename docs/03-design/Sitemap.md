# Cubiland — Sitemap

**Version:** 1.0  
**Status:** Completed  
**Last Updated:** 2026-11-21

## 1. Overview

This document defines the information architecture and hierarchical structure of Cubiland.

It describes the platform's main sections, pages, and navigation relationships.

## 2. Main Application Structure

### 2.1 Dashboard
- Dashboard Overview
- Quick Access
- Learning Progress
- Recent Activity

### 2.2 Learning
- Courses
- Course Details
- Lessons
- Learning Paths
- Video Lessons
- Premium Lessons

### 2.3 Algorithms
- Algorithm Library
- Algorithm Details
- Algorithm Practice

### 2.4 Practice
- Practice
- Training Categories

### 2.5 Timer
- Timer
- Scramble
- Solve History

### 2.6 Statistics & Progress
- Performance Statistics
- Personal Records
- Average Times
- Progress Tracking

### 2.7 Profile & Gamification
- User Profile
- Stars
- Levels
- Achievements
- Rewards

### 2.8 Shop
- Shop
- Currency
- Cosmetics

### 2.9 Settings
- Account Settings
- Application Preferences
- Timer Settings
- Interface Settings

### 2.10 Premium
- Premium Overview
- Premium Features
- Subscription

## 3. Authentication

- Login
- Registration
- Email Verification (`/verify-email?token=...`, opened from the verification email)
- Password Recovery (request a reset email)
- Reset Password (`/reset-password?token=...`, opened from the reset email)

## 4. Navigation Structure

The main application navigation provides access to the primary platform sections.

Profile and Gamification are combined into one section. Profile access is located in the bottom user navigation area rather than as a separate main sidebar item.

Practice and Timer are separate navigation sections.

## 5. Future Expansion

The following areas are reserved for potential future development:

- Community
- Challenges
- Competitions
- Administration

These areas are not considered part of the current MVP unless explicitly included in the final product scope. Administration was confirmed as post-MVP on 2026-12-22.

## 6. Information Architecture Reference

**Figma Sitemap:** [Cubiland — Figma Sitemap](https://www.figma.com/design/koIB4YZF2P1bfkXj0xOpLa/Cubiland-%E2%80%94-UX-UI-Design?node-id=2-2&t=kjRGJoPFvCzcoXBv-4)

The Figma information architecture diagram serves as the visual reference for the platform's navigation hierarchy.