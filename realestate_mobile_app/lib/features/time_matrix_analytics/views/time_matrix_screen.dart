import 'package:flutter/material.dart';
import '../../../core/database/app_database.dart';
import '../../../core/theme/app_theme.dart';
import '../models/time_metric_models.dart';
import '../services/sales_velocity_calculator.dart';
import '../../call_manager/views/post_call_review_dialog.dart';

class TimeMatrixScreen extends StatefulWidget {
  const TimeMatrixScreen({super.key});

  @override
  State<TimeMatrixScreen> createState() => _TimeMatrixScreenState();
}

class _TimeMatrixScreenState extends State<TimeMatrixScreen> {
  @override
  void initState() {
    super.initState();
    AppDatabase.instance.init().then((_) {
      if (mounted) setState(() {});
    });
  }

  String _formatBudget(double budget) {
    if (budget <= 0) return '₹0';
    if (budget >= 10000000) {
      return '₹${(budget / 10000000).toStringAsFixed(2)} Cr';
    }
    return '₹${(budget / 100000).toStringAsFixed(0)} L';
  }

  String _shortStage(String name) {
    final lower = name.toLowerCase();
    if (lower.contains('new')) return 'New lead';
    if (lower.contains('visit')) return 'Site visit';
    if (lower.contains('token') || lower.contains('biana')) return 'Token';
    if (lower.contains('close') || lower.contains('won')) return 'Closed';
    return name;
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<int>(
      valueListenable: AppDatabase.instance.dataVersionNotifier,
      builder: (context, _, __) {
        final macro = SalesVelocityCalculator.calculateMacroSummary();
        final stageVelocities = SalesVelocityCalculator.calculateStageVelocities();
        final microCycles = SalesVelocityCalculator.calculateMicroCycles();

        return Scaffold(
          backgroundColor: AppTheme.background,
          body: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 96),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    _buildKpiCard(
                      'Average cycle',
                      '${macro.averageCycleDays.toStringAsFixed(1)} days',
                      AppTheme.indigoBottom,
                    ),
                    const SizedBox(width: 12),
                    _buildKpiCard(
                      'Open pipeline',
                      _formatBudget(macro.totalPipelineValueInr),
                      AppTheme.indigoBottom,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    _buildKpiCard(
                      'Conversion',
                      '${macro.conversionRatePct.toStringAsFixed(0)}%',
                      AppTheme.indigoBottom,
                    ),
                    const SizedBox(width: 12),
                    _buildKpiCard(
                      'Stalled',
                      '${macro.totalStalledDeals}',
                      macro.totalStalledDeals > 0 ? AppTheme.dangerRed : AppTheme.textPrimary,
                    ),
                  ],
                ),
                const SizedBox(height: 16),

                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: AppTheme.cardDecoration(radius: 22),
                  child: Column(
                    children: List.generate(stageVelocities.length, (i) {
                      final metric = stageVelocities[i];
                      final slaDays = (metric.slaHours / 24).ceil();
                      final progress = slaDays > 0
                          ? (metric.averageDaysInStage / slaDays).clamp(0.0, 1.0)
                          : (metric.leadsCount > 0 ? 1.0 : 0.0);
                      final isClosed = metric.stageName.toLowerCase().contains('close');
                      final barColor = isClosed
                          ? AppTheme.successGreen
                          : (metric.stalledCount > 0 ? AppTheme.dangerRed : AppTheme.indigoBottom);

                      return Padding(
                        padding: EdgeInsets.only(bottom: i == stageVelocities.length - 1 ? 0 : 14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  '${_shortStage(metric.stageName)} · ${metric.leadsCount}',
                                  style: const TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w700,
                                    color: AppTheme.textPrimary,
                                  ),
                                ),
                                Text(
                                  slaDays > 0
                                      ? '${metric.averageDaysInStage.toStringAsFixed(1)}d / ${slaDays}d'
                                      : '${metric.averageDaysInStage.toStringAsFixed(0)}d',
                                  style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w500,
                                    color: AppTheme.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 7),
                            ClipRRect(
                              borderRadius: BorderRadius.circular(6),
                              child: LinearProgressIndicator(
                                value: progress,
                                minHeight: 7,
                                backgroundColor: const Color(0xFFE8ECF4),
                                valueColor: AlwaysStoppedAnimation<Color>(barColor),
                              ),
                            ),
                          ],
                        ),
                      );
                    }),
                  ),
                ),
                const SizedBox(height: 16),

                ...microCycles.map(_buildMicroCycleCard),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildKpiCard(String title, String value, Color valueColor) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
        decoration: AppTheme.cardDecoration(radius: 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w500,
                color: AppTheme.textSecondary,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              value,
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w800,
                color: valueColor,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildMicroCycleCard(ClientMicroCycle cycle) {
    final stageName = _shortStage(cycle.currentStageName);
    final statusLine = cycle.isOverdue
        ? '${cycle.daysInCurrentStage} days in $stageName, overdue'
        : '${cycle.daysInCurrentStage} days in $stageName';

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(18),
      decoration: AppTheme.cardDecoration(radius: 22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  cycle.leadName,
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: AppTheme.textPrimary,
                  ),
                ),
              ),
              Text(
                _formatBudget(cycle.budgetInr),
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  color: AppTheme.textPrimary,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            statusLine,
            style: TextStyle(
              fontSize: 13.5,
              fontWeight: cycle.isOverdue ? FontWeight.w700 : FontWeight.w500,
              color: cycle.isOverdue ? AppTheme.dangerRed : AppTheme.textSecondary,
            ),
          ),
          const SizedBox(height: 14),
          AppTheme.primaryButton(
            label: 'Move to next stage',
            onPressed: () {
              PostCallReviewDialog.show(
                context,
                phoneNumber: cycle.phoneNumber,
                initialName: cycle.leadName,
                suggestedSummary: '',
                suggestedActionable: '',
                onSaved: () => setState(() {}),
              );
            },
          ),
        ],
      ),
    );
  }
}
