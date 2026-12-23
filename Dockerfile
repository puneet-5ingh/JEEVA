# syntax=docker/dockerfile:1.7
FROM node:24-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
RUN apk add --no-cache libc6-compat
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Prisma generate and Next build must not depend on a live production database.
ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/jeeva_build?schema=public"
ARG NEXT_PUBLIC_SUPPORT_EMAIL=""
ARG NEXT_PUBLIC_SUPPORT_WHATSAPP=""
ENV NEXT_PUBLIC_SUPPORT_EMAIL=${NEXT_PUBLIC_SUPPORT_EMAIL}
ENV NEXT_PUBLIC_SUPPORT_WHATSAPP=${NEXT_PUBLIC_SUPPORT_WHATSAPP}
RUN npm run build

# Separate one-shot image used by Compose to apply committed migrations.
FROM deps AS migrator
COPY prisma ./prisma
COPY package.json package-lock.json ./
CMD ["npm", "run", "db:deploy"]

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
# Owner screens, invoices and day-wise reports are read in India time. Without this the container runs in UTC.
ENV TZ=Asia/Kolkata
RUN apk add --no-cache tzdata
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
# Persistent folders (Docker volumes) for seller KYC documents and uploaded photos; the app runs as nextjs and must be able to write there.
RUN mkdir -p /var/lib/jeeva/seller-kyc /var/lib/jeeva/media && chown -R nextjs:nodejs /var/lib/jeeva
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
