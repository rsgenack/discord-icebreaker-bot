#!/bin/bash

set -e

# Service configuration
SERVICE_NAME="jit-icebreaker-bot"
REGION="us-central1"
IMAGE_NAME="gcr.io/jews-in-tech/jit-icebreaker-bot"

# Check if .env file exists
if [ ! -f .env ]; then
  echo "Error: .env file not found"
  exit 1
fi

# Parse .env file and extract variables
# This script reads .env and exports variables, skipping comments and empty lines
export $(grep -v '^#' .env | grep -v '^$' | xargs)

# Check required variables
if [ -z "$DISCORD_TOKEN" ]; then
  echo "Error: DISCORD_TOKEN not found in .env"
  exit 1
fi

if [ -z "$ICEBREAKERS_CHANNEL_ID" ]; then
  echo "Error: ICEBREAKERS_CHANNEL_ID not found in .env"
  exit 1
fi

# Use project ID from .env or default
PROJECT_ID=${googlecloud_project_id:-"jews-in-tech"}

echo "🚀 Deploying $SERVICE_NAME to Google Cloud Run"
echo "Project: $PROJECT_ID"
echo "Region: $REGION"
echo ""

# Set the project
gcloud config set project $PROJECT_ID

# Build the Docker image
echo "📦 Building Docker image..."
gcloud builds submit --tag $IMAGE_NAME

# Deploy to Cloud Run
# Note: min-instances=1 keeps the container alive for the Discord bot to maintain WebSocket connection
echo "🚀 Deploying to Cloud Run..."
gcloud run deploy $SERVICE_NAME \
  --image $IMAGE_NAME \
  --region $REGION \
  --platform managed \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 1 \
  --max-instances 1 \
  --timeout 3600 \
  --set-env-vars "DISCORD_TOKEN=$DISCORD_TOKEN,ICEBREAKERS_CHANNEL_ID=$ICEBREAKERS_CHANNEL_ID"

echo ""
echo "✅ Deployment complete!"
echo ""
echo "View logs:"
echo "  gcloud run services logs read $SERVICE_NAME --region $REGION --follow"
echo ""
echo "Check status:"
echo "  gcloud run services describe $SERVICE_NAME --region $REGION"

