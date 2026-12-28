import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../../core/database/app_database.dart';
import '../../../core/database/models/lead_entity.dart';
import '../../../core/theme/app_theme.dart';
import '../../call_manager/views/post_call_review_dialog.dart';
import 'add_edit_lead_dialog.dart';

class LeadsPipelineScreen extends StatefulWidget {
  const LeadsPipelineScreen({super.key});

  @override
  State<LeadsPipelineScreen> createState() => _LeadsPipelineScreenState();
}

class _LeadsPipelineScreenState extends State<LeadsPipelineScreen> {
  String _selectedStageId = 'all';
  String _searchQuery = '';
  final TextEditingController _searchController = TextEditingController();

  @override
  void initState() {
    super.initState();
    AppDatabase.instance.init().then((_) async {
      if (mounted) setState(() {});
      await AppDatabase.instance.syncLeadsFromServer();
      if (mounted) setState(() {});
    });
  }

  Future<void> _refreshLeads() async {
    await AppDatabase.instance.syncLeadsFromServer();
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<LeadEntity> _getFilteredLeads() {
    var leads = AppDatabase.instance.getLeadsByStage(_selectedStageId);
    if (_searchQuery.trim().isNotEmpty) {
      final q = _searchQuery.toLowerCase();
      leads = leads
          .where((l) =>
              l.name.toLowerCase().contains(q) ||
              l.phoneNumber.contains(q) ||
              l.preferredLocation.toLowerCase().contains(q))
          .toList();
    }
    return leads;
  }

  void _openAddNote(LeadEntity lead) {
    AppDatabase.instance.markLeadCallsSeen(lead.id);
    PostCallReviewDialog.show(
      context,
      phoneNumber: lead.phoneNumber,
      initialName: lead.name,
      suggestedSummary: '',
      suggestedActionable: '',
      onSaved: () => setState(() {}),
    );
  }

  void _openEditLead(LeadEntity lead) {
    AppDatabase.instance.markLeadCallsSeen(lead.id);
    AddEditLeadDialog.show(
      context,
      lead: lead,
      onSaved: () => setState(() {}),
    );
  }

  String _formatBudget(double budget) {
    if (budget <= 0) return 'Budget TBD';
    if (budget >= 10000000) {
      return '₹${(budget / 10000000).toStringAsFixed(2)} Cr';
    }
    return '₹${(budget / 100000).toStringAsFixed(0)} L';
  }

  String _shortStageLabel(String stageId, String fullName) {
    switch (stageId) {
      case 'new_lead':
        return 'New';
      case 'site_visit_scheduled':
        return 'Visit';
      case 'token_biana_pending':
        return 'Token';
      case 'deal_closed':
        return 'Closed';
      default:
        return fullName.split(' ').first;
    }
  }

  @override
  Widget build(BuildContext context) {
    final stages = AppDatabase.instance.getAllStages();

    return ValueListenableBuilder<int>(
      valueListenable: AppDatabase.instance.dataVersionNotifier,
      builder: (context, _, __) {
        final leads = _getFilteredLeads();
        return Scaffold(
          backgroundColor: AppTheme.background,
          body: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 6, 20, 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Search',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 6),
                    TextField(
                      controller: _searchController,
                      decoration: AppTheme.inputDecoration(hintText: 'Name, phone or location').copyWith(
                        suffixIcon: _searchQuery.isNotEmpty
                            ? IconButton(
                                icon: const Icon(Icons.clear, size: 18, color: AppTheme.textSecondary),
                                onPressed: () => setState(() {
                                  _searchController.clear();
                                  _searchQuery = '';
                                }),
                              )
                            : null,
                      ),
                      onChanged: (val) => setState(() => _searchQuery = val),
                    ),
                  ],
                ),
              ),
              SizedBox(
                height: 44,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  children: [
                    _buildStagePill('all', 'All', AppDatabase.instance.getAllLeads().length),
                    ...stages.map(
                      (s) => _buildStagePill(
                        s.id,
                        _shortStageLabel(s.id, s.stageName),
                        AppDatabase.instance.getLeadsByStage(s.id).length,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              Expanded(
                child: RefreshIndicator(
                  onRefresh: _refreshLeads,
                  child: leads.isEmpty
                      ? ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.fromLTRB(20, 40, 20, 80),
                          children: [
                            Container(
                              padding: const EdgeInsets.all(24),
                              decoration: AppTheme.cardDecoration(),
                              child: Column(
                                children: [
                                  const Text(
                                    'No clients yet',
                                    style: TextStyle(
                                      fontSize: 18,
                                      fontWeight: FontWeight.w800,
                                      color: AppTheme.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  const Text(
                                    'Add your first client or receive a call to auto-log.',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(fontSize: 13, color: AppTheme.textSecondary),
                                  ),
                                  const SizedBox(height: 16),
                                  AppTheme.primaryButton(
                                    label: 'Add client',
                                    onPressed: () => AddEditLeadDialog.show(context, onSaved: () => setState(() {})),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        )
                      : ListView.builder(
                          padding: const EdgeInsets.fromLTRB(20, 4, 20, 90),
                          itemCount: leads.length,
                          itemBuilder: (ctx, index) => _buildLeadCard(leads[index]),
                        ),
                ),
              ),
            ],
          ),
          floatingActionButton: Container(
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [AppTheme.indigoTop, AppTheme.indigoBottom],
              ),
              borderRadius: BorderRadius.circular(18),
              boxShadow: [
                BoxShadow(
                  color: AppTheme.indigoBottom.withValues(alpha: 0.32),
                  blurRadius: 14,
                  offset: const Offset(0, 6),
                ),
              ],
            ),
            child: Material(
              color: Colors.transparent,
              child: InkWell(
                borderRadius: BorderRadius.circular(18),
                onTap: () => AddEditLeadDialog.show(context, onSaved: () => setState(() {})),
                child: const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.person_add_alt_1_rounded, color: Colors.white, size: 18),
                      SizedBox(width: 8),
                      Text(
                        'Add client',
                        style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13.5),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildStagePill(String stageId, String label, int count) {
    final isSelected = _selectedStageId == stageId;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: GestureDetector(
        onTap: () => setState(() => _selectedStageId = stageId),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            gradient: isSelected
                ? const LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [AppTheme.indigoTop, AppTheme.indigoBottom],
                  )
                : null,
            color: isSelected ? null : AppTheme.surface,
            borderRadius: BorderRadius.circular(14),
            boxShadow: [
              BoxShadow(
                color: (isSelected ? AppTheme.indigoBottom : AppTheme.textPrimary).withValues(alpha: isSelected ? 0.24 : 0.05),
                blurRadius: 10,
                offset: const Offset(0, 3),
              ),
            ],
          ),
          child: Text(
            '$label $count',
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: isSelected ? Colors.white : AppTheme.textPrimary,
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildLeadCard(LeadEntity lead) {
    final stage = AppDatabase.instance.getStageById(lead.currentStageId);
    final shortStage = _shortStageLabel(lead.currentStageId, stage?.stageName ?? 'Lead');
    final isClosed = lead.currentStageId == 'deal_closed';
    final statusColor = isClosed ? AppTheme.successGreen : AppTheme.indigoBottom;
    final unreadCalls = (lead.customFieldsData['unreadCallCount'] as num?)?.toInt() ?? 0;
    final totalCalls = (lead.customFieldsData['totalCallCount'] as num?)?.toInt() ?? 0;

    final baseSubtitle = lead.daysSinceContact == 0
        ? 'Updated today'
        : 'No contact for ${lead.daysSinceContact} days';
    final subtitleLine = totalCalls > 1 ? '$baseSubtitle · $totalCalls calls' : baseSubtitle;

    final locText = lead.preferredLocation.trim().isNotEmpty && lead.preferredLocation != 'Not Specified'
        ? ', ${lead.preferredLocation}'
        : '';

    final followUpDate = AppDatabase.instance.getNextFollowUpDate(lead);
    final followUpPriority = AppDatabase.instance.getFollowUpPriority(followUpDate);
    String? followUpLabel;
    Color followUpBg = const Color(0xFFEAEBFA);
    Color followUpFg = AppTheme.indigoBottom;
    if (followUpDate != null) {
      final dateStr = DateFormat('dd MMM').format(followUpDate);
      if (followUpPriority == 0) {
        followUpLabel = 'Overdue · $dateStr';
        followUpBg = const Color(0xFFFEE2E2);
        followUpFg = AppTheme.dangerRed;
      } else if (followUpPriority == 1) {
        followUpLabel = 'Today';
        followUpBg = const Color(0xFFFEF3C7);
        followUpFg = const Color(0xFFB45309);
      } else {
        followUpLabel = 'Follow-up · $dateStr';
      }
    }

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => _openEditLead(lead),
      child: Container(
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
                    lead.name,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: AppTheme.textPrimary,
                    ),
                  ),
                ),
                if (unreadCalls > 0) ...[
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: const Color(0xFF25D366),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(
                      '$unreadCalls',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: () => AppDatabase.instance.markLeadCallsSeen(lead.id),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: const Color(0xFFE8FBF0),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: const Color(0xFF25D366)),
                      ),
                      child: const Text(
                        'OK',
                        style: TextStyle(
                          color: Color(0xFF128C4A),
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                ],
                Text(
                  shortStage,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: statusColor,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '${_formatBudget(lead.budgetInr)} · ${lead.inventoryType}$locText',
              style: const TextStyle(
                fontSize: 14.5,
                fontWeight: FontWeight.w600,
                color: AppTheme.textPrimary,
              ),
            ),
            const SizedBox(height: 4),
            Row(
              children: [
                Expanded(
                  child: Text(
                    subtitleLine,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: lead.isCold ? FontWeight.w600 : FontWeight.w400,
                      color: lead.isCold ? AppTheme.dangerRed : AppTheme.textSecondary,
                    ),
                  ),
                ),
                if (followUpLabel != null)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                    decoration: BoxDecoration(
                      color: followUpBg,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      followUpLabel,
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: followUpFg,
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: AppTheme.secondaryButton(
                    label: 'Add note',
                    onPressed: () => _openAddNote(lead),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: AppTheme.primaryButton(
                    label: 'Edit',
                    onPressed: () => _openEditLead(lead),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
