import { Injectable, NotImplementedException } from '@nestjs/common';
import type { AIPredictionLog } from '../entities/ai-prediction-log.entity';

export interface ShadowModeStats {
  totalPredictions: number;
  evaluatedPredictions: number;
  accuratePredictions: number;
  inaccuratePredictions: number;
  accuracyRate: number;
  averageConfidence: number;
  confidenceDistribution: {
    high: number; // >= 0.95
    medium: number; // >= 0.75
    low: number; // < 0.75
  };
  byModel: Record<string, { total: number; accurate: number; rate: number }>;
  recentTrend: Array<{ date: string; accuracy: number; count: number }>;
}

export interface OutlierResult {
  id: string;
  issueId: string;
  confidence: number;
  predictedPriority: string;
  actualPriority: string;
  predictedLabels: string[];
  actualLabels: string[];
  createdAt: Date;
  reason: string;
}

@Injectable()
export class PredictionAnalyticsService {
  getShadowModeStats(_daysLookback = 30): Promise<ShadowModeStats> {
    return Promise.reject(
      new NotImplementedException(
        'Prediction aggregate visibility requires C4 qualification',
      ),
    );
  }

  getOutliers(_limit = 20): Promise<OutlierResult[]> {
    return Promise.reject(
      new NotImplementedException(
        'Prediction collection visibility requires C4 qualification',
      ),
    );
  }

  getPendingReview(_limit = 50): Promise<AIPredictionLog[]> {
    return Promise.reject(
      new NotImplementedException(
        'Prediction collection visibility requires C4 qualification',
      ),
    );
  }
}
