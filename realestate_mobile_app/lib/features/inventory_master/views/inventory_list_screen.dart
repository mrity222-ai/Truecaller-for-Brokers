import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../core/database/app_database.dart';
import '../../../core/database/models/inventory_entity.dart';
import '../../../core/network/api_client.dart';
import '../../../core/services/auth_service.dart';
import '../../../core/services/settings_service.dart';
import '../../../core/theme/app_theme.dart';
import 'add_edit_inventory_dialog.dart';

class InventoryListScreen extends StatefulWidget {
  const InventoryListScreen({super.key});

  @override
  State<InventoryListScreen> createState() => _InventoryListScreenState();
}

class _InventoryListScreenState extends State<InventoryListScreen> {
  String _selectedStatusFilter = 'ALL';
  String _searchQuery = '';
  final TextEditingController _searchController = TextEditingController();

  @override
  void initState() {
    super.initState();
    AppDatabase.instance.init().then((_) async {
      if (mounted) setState(() {});
      await AppDatabase.instance.syncInventoriesFromServer();
      if (mounted) setState(() {});
    });
  }

  Future<void> _refreshInventories() async {
    await AppDatabase.instance.syncInventoriesFromServer();
    if (mounted) setState(() {});
  }

  Future<void> _shareStoryLink(InventoryEntity item) async {
    final brokerId = AuthService.instance.currentSession?.userId ?? '';
    if (!AuthService.instance.isLoggedIn || brokerId.trim().isEmpty) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Please sign in first to generate a shareable story link.'),
            backgroundColor: AppTheme.dangerRed,
          ),
        );
      }
      return;
    }

    if (!item.isSynced) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('This property is not synced yet. Please sync first before sharing.'),
            backgroundColor: AppTheme.dangerRed,
          ),
        );
      }
      return;
    }

    final baseUrl = SettingsService.instance.current.serverUrl.trim().replaceAll(RegExp(r'/+$'), '');
    try {
      final res = await ApiClient.instance.post(
        '/api/v1/stories/generate',
        queryParameters: {'unitId': item.id, 'brokerId': brokerId},
      );
      String? storyUrl;
      if (res.data is Map) {
        final serverUrl = res.data['storyUrl']?.toString().trim() ?? '';
        final shortCode = res.data['shortCode']?.toString().trim() ?? '';
        if (serverUrl.isNotEmpty) {
          storyUrl = serverUrl;
        } else if (shortCode.isNotEmpty) {
          storyUrl = '$baseUrl/s/$shortCode';
        }
      }

      if (storyUrl == null || storyUrl.isEmpty) {
        throw StateError('Missing story link in server response');
      }

      await Clipboard.setData(ClipboardData(text: storyUrl));
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Story link copied: $storyUrl'),
            backgroundColor: AppTheme.indigoBottom,
          ),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Could not create story link. Please sign in or sync this property first.'),
            backgroundColor: AppTheme.dangerRed,
          ),
        );
      }
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<InventoryEntity> _getFilteredInventories() {
    var list = AppDatabase.instance.getAllInventories();

    if (_selectedStatusFilter != 'ALL') {
      list = list.where((i) => i.status == _selectedStatusFilter).toList();
    }

    if (_searchQuery.trim().isNotEmpty) {
      final q = _searchQuery.toLowerCase();
      list = list
          .where((i) =>
              i.projectName.toLowerCase().contains(q) ||
              i.unitNumber.toLowerCase().contains(q) ||
              i.location.toLowerCase().contains(q) ||
              i.unitType.toLowerCase().contains(q))
          .toList();
    }

    return list;
  }

  String _formatPrice(double price) {
    if (price <= 0) return 'Price TBD';
    if (price >= 10000000) {
      return '₹${(price / 10000000).toStringAsFixed(2)} Cr';
    }
    return '₹${(price / 100000).toStringAsFixed(0)} L';
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<int>(
      valueListenable: AppDatabase.instance.dataVersionNotifier,
      builder: (context, _, __) {
        final inventories = _getFilteredInventories();
        final all = AppDatabase.instance.getAllInventories();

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
                      decoration: AppTheme.inputDecoration(hintText: 'Project or unit').copyWith(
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
                    _buildStatusPill('ALL', 'All', all.length),
                    _buildStatusPill('AVAILABLE', 'Available', all.where((i) => i.status == 'AVAILABLE').length),
                    _buildStatusPill('BLOCKED', 'Blocked', all.where((i) => i.status == 'BLOCKED').length),
                    _buildStatusPill('SOLD', 'Sold', all.where((i) => i.status == 'SOLD').length),
                  ],
                ),
              ),
              const SizedBox(height: 10),
              Expanded(
                child: RefreshIndicator(
                  onRefresh: _refreshInventories,
                  child: inventories.isEmpty
                      ? ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.fromLTRB(20, 64, 20, 90),
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 28),
                              decoration: AppTheme.cardDecoration(radius: 24),
                              child: Column(
                                children: [
                                  const Text(
                                    'No properties yet',
                                    style: TextStyle(
                                      fontSize: 20,
                                      fontWeight: FontWeight.w800,
                                      color: AppTheme.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  const Text(
                                    'Add your first unit to see it here.',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(fontSize: 14, color: AppTheme.textSecondary),
                                  ),
                                  const SizedBox(height: 20),
                                  AppTheme.primaryButton(
                                    label: 'Add property',
                                    onPressed: () => AddEditInventoryDialog.show(context, onSaved: () => setState(() {})),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        )
                      : ListView.builder(
                          padding: const EdgeInsets.fromLTRB(20, 4, 20, 90),
                          itemCount: inventories.length,
                          itemBuilder: (ctx, index) => _buildInventoryCard(inventories[index]),
                        ),
                ),
              ),
            ],
          ),
          floatingActionButton: inventories.isNotEmpty
              ? Container(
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
                      onTap: () => AddEditInventoryDialog.show(context, onSaved: () => setState(() {})),
                      child: const Padding(
                        padding: EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.add_home_work_rounded, color: Colors.white, size: 18),
                            SizedBox(width: 8),
                            Text(
                              'Add property',
                              style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13.5),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                )
              : null,
        );
      },
    );
  }

  Widget _buildStatusPill(String key, String label, int count) {
    final isSelected = _selectedStatusFilter == key;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: GestureDetector(
        onTap: () => setState(() => _selectedStatusFilter = key),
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

  Widget _buildInventoryCard(InventoryEntity item) {
    Color statusColor = AppTheme.successGreen;
    String statusText = 'Available';

    if (item.status == 'BLOCKED') {
      statusColor = Colors.amber.shade800;
      statusText = 'Blocked';
    } else if (item.status == 'SOLD') {
      statusColor = AppTheme.dangerRed;
      statusText = 'Sold';
    }

    final locText = item.location.trim().isNotEmpty ? ', ${item.location}' : '';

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
                  '${item.projectName} · ${item.unitNumber}',
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: AppTheme.textPrimary,
                  ),
                ),
              ),
              Text(
                statusText,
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
            '${_formatPrice(item.askingPriceInr)} · ${item.unitType}$locText',
            style: const TextStyle(
              fontSize: 14.5,
              fontWeight: FontWeight.w600,
              color: AppTheme.textPrimary,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            '${item.superAreaSqft.toStringAsFixed(0)} sq ft',
            style: const TextStyle(fontSize: 13, color: AppTheme.textSecondary),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: AppTheme.secondaryButton(
                  label: 'Share link',
                  onPressed: () => _shareStoryLink(item),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: AppTheme.primaryButton(
                  label: 'Edit',
                  onPressed: () => AddEditInventoryDialog.show(context, item: item, onSaved: () => setState(() {})),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
