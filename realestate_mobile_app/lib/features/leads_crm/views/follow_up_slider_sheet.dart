import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../../core/database/app_database.dart';
import '../../../core/database/models/lead_entity.dart';
import '../../../core/theme/app_theme.dart';
import 'add_edit_lead_dialog.dart';

class FollowUpSliderSheet extends StatefulWidget {
  const FollowUpSliderSheet({super.key});

  static Future<void> show(BuildContext context) {
    return showGeneralDialog(
      context: context,
      barrierDismissible: true,
      barrierLabel: 'Notifications',
      barrierColor: Colors.black.withValues(alpha: 0.35),
      transitionDuration: const Duration(milliseconds: 240),
      pageBuilder: (ctx, anim, secondaryAnim) => const Align(
        alignment: Alignment.centerRight,
        child: FollowUpSliderSheet(),
      ),
      transitionBuilder: (ctx, anim, secondaryAnim, child) {
        final curved = CurvedAnimation(parent: anim, curve: Curves.easeOutCubic);
        return SlideTransition(
          position: Tween<Offset>(
            begin: const Offset(1.0, 0.0),
            end: Offset.zero,
          ).animate(curved),
          child: child,
        );
      },
    );
  }

  @override
  State<FollowUpSliderSheet> createState() => _FollowUpSliderSheetState();
}

class _FollowUpSliderSheetState extends State<FollowUpSliderSheet> {
  int _selectedTab = 0; // 0 = Today Follow-ups, 1 = Follow-ups

  String _formatBudget(double budget) {
    if (budget <= 0) return 'Budget TBD';
    if (budget >= 10000000) {
      return '₹${(budget / 10000000).toStringAsFixed(2)} Cr';
    }
    return '₹${(budget / 100000).toStringAsFixed(0)} L';
  }

  String _latestRemark(LeadEntity lead) {
    final logs = AppDatabase.instance.getLogsForLead(lead.id);
    if (logs.isNotEmpty) {
      final msg = logs.first.hindiSummary.trim();
      if (msg.isNotEmpty) return msg;
      final act = logs.first.actionItem.trim();
      if (act.isNotEmpty) return act;
    }
    final rawHist = lead.customFieldsData['remarksHistory'];
    if (rawHist is List && rawHist.isNotEmpty) {
      return rawHist.first.toString();
    }
    return '';
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.of(context).size.width * 0.88;

    return Material(
      color: Colors.transparent,
      child: Container(
        width: width > 420 ? 420 : width,
        height: double.infinity,
        decoration: const BoxDecoration(
          color: AppTheme.background,
          borderRadius: BorderRadius.horizontal(left: Radius.circular(26)),
          boxShadow: [
            BoxShadow(
              color: Color(0x240F172A),
              blurRadius: 28,
              offset: Offset(-6, 0),
            ),
          ],
        ),
        child: SafeArea(
          left: false,
          child: ValueListenableBuilder<int>(
            valueListenable: AppDatabase.instance.dataVersionNotifier,
            builder: (context, _, __) {
              final allLeads = AppDatabase.instance.getAllLeads();
              final todayLeads = AppDatabase.instance.sortByFollowUpPriority(
                allLeads.where((l) {
                  final p = AppDatabase.instance.getFollowUpPriority(
                    AppDatabase.instance.getNextFollowUpDate(l),
                  );
                  return p == 0 || p == 1;
                }).toList(),
              );
              final allFollowUps = AppDatabase.instance.sortLatestFollowUpsFirst(
                allLeads
                    .where((l) => AppDatabase.instance.getNextFollowUpDate(l) != null)
                    .toList(),
              );
              final activeList = _selectedTab == 0 ? todayLeads : allFollowUps;

              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 16, 12, 12),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEAEBFA),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(
                            Icons.notifications_active_rounded,
                            color: AppTheme.indigoBottom,
                            size: 20,
                          ),
                        ),
                        const SizedBox(width: 12),
                        const Expanded(
                          child: Text(
                            'Notifications',
                            style: TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w800,
                              color: AppTheme.textPrimary,
                            ),
                          ),
                        ),
                        IconButton(
                          onPressed: () => Navigator.pop(context),
                          icon: const Icon(Icons.close_rounded, color: AppTheme.textSecondary),
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 18),
                    child: Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEAEBFA),
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: _buildSegmentTab(
                              index: 0,
                              label: 'Today Follow-ups',
                              count: todayLeads.length,
                              badgeColor: AppTheme.dangerRed,
                            ),
                          ),
                          Expanded(
                            child: _buildSegmentTab(
                              index: 1,
                              label: 'Follow-ups',
                              count: allFollowUps.length,
                              badgeColor: AppTheme.indigoBottom,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Expanded(
                    child: activeList.isEmpty
                        ? Center(
                            child: Padding(
                              padding: const EdgeInsets.all(24),
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(
                                    Icons.event_available_rounded,
                                    size: 46,
                                    color: AppTheme.textSecondary.withValues(alpha: 0.45),
                                  ),
                                  const SizedBox(height: 10),
                                  Text(
                                    _selectedTab == 0
                                        ? 'No follow-ups due today'
                                        : 'No scheduled follow-ups yet',
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w700,
                                      color: AppTheme.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  const Text(
                                    'Call remarks with follow-up dates will appear here.',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(fontSize: 12.5, color: AppTheme.textSecondary),
                                  ),
                                ],
                              ),
                            ),
                          )
                        : ListView.builder(
                            padding: const EdgeInsets.fromLTRB(18, 2, 18, 24),
                            itemCount: activeList.length,
                            itemBuilder: (ctx, idx) => _buildFollowUpCard(activeList[idx]),
                          ),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }

  Widget _buildSegmentTab({
    required int index,
    required String label,
    required int count,
    required Color badgeColor,
  }) {
    final isSelected = _selectedTab == index;
    return GestureDetector(
      onTap: () => setState(() => _selectedTab = index),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
        decoration: BoxDecoration(
          color: isSelected ? AppTheme.surface : Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          boxShadow: isSelected
              ? [
                  BoxShadow(
                    color: AppTheme.textPrimary.withValues(alpha: 0.08),
                    blurRadius: 8,
                    offset: const Offset(0, 2),
                  ),
                ]
              : [],
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                  color: isSelected ? AppTheme.textPrimary : AppTheme.textSecondary,
                ),
              ),
            ),
            const SizedBox(width: 5),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
              decoration: BoxDecoration(
                color: count > 0
                    ? badgeColor.withValues(alpha: isSelected ? 0.14 : 0.12)
                    : AppTheme.background,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                '$count',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: count > 0 ? badgeColor : AppTheme.textSecondary,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFollowUpCard(LeadEntity lead) {
    final date = AppDatabase.instance.getNextFollowUpDate(lead);
    final priority = AppDatabase.instance.getFollowUpPriority(date);
    final dateStr = date != null ? DateFormat('dd MMM').format(date) : '';
    final remark = _latestRemark(lead);

    Color pillBg = const Color(0xFFEAEBFA);
    Color pillFg = AppTheme.indigoBottom;
    String pillText = dateStr.isNotEmpty ? dateStr : 'Follow-up';
    if (priority == 0) {
      pillBg = const Color(0xFFFEE2E2);
      pillFg = AppTheme.dangerRed;
      pillText = 'Overdue · $dateStr';
    } else if (priority == 1) {
      pillBg = const Color(0xFFFEF3C7);
      pillFg = const Color(0xFFB45309);
      pillText = 'Today';
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: AppTheme.cardDecoration(radius: 18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: () {
          AppDatabase.instance.markLeadCallsSeen(lead.id);
          final navContext = Navigator.of(context, rootNavigator: true).context;
          Navigator.pop(context);
          AddEditLeadDialog.show(navContext, lead: lead);
        },
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      lead.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: AppTheme.textPrimary,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: pillBg,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      pillText,
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        color: pillFg,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                '${lead.phoneNumber} · ${_formatBudget(lead.budgetInr)} · ${lead.inventoryType}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppTheme.textSecondary,
                ),
              ),
              if (remark.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(
                  remark,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppTheme.textPrimary,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
