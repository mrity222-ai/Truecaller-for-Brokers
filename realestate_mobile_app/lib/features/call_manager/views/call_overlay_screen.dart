import 'package:flutter/material.dart';
import '../../../core/native_bridge/call_overlay_bridge.dart';
import '../../../core/theme/app_theme.dart';
import 'post_call_review_dialog.dart';

class CallOverlayScreen extends StatefulWidget {
  const CallOverlayScreen({super.key});

  @override
  State<CallOverlayScreen> createState() => _CallOverlayScreenState();
}

class _CallOverlayScreenState extends State<CallOverlayScreen> {
  bool _hasOverlayPermission = false;
  bool _hasCutCallPermission = false;

  @override
  void initState() {
    super.initState();
    _checkPermission();
  }

  Future<void> _checkPermission() async {
    final hasPerm = await CallOverlayBridge.checkOverlayPermission();
    final hasCutPerm = await CallOverlayBridge.checkCutCallPermission();
    if (mounted) {
      setState(() {
        _hasOverlayPermission = hasPerm;
        _hasCutCallPermission = hasCutPerm;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.background,
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 90),
        children: [
          Container(
            padding: const EdgeInsets.all(20),
            decoration: AppTheme.cardDecoration(radius: 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Call card',
                  style: TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                    color: AppTheme.textPrimary,
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  "Shows caller name, quotation, last call date, and last summary in the center of the screen with a Cut Call button.",
                  style: TextStyle(
                    fontSize: 13.5,
                    color: AppTheme.textSecondary,
                    height: 1.35,
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  _hasOverlayPermission ? 'Overlay: Permission granted' : 'Overlay: Permission required',
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: _hasOverlayPermission ? AppTheme.successGreen : Colors.orange.shade800,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  _hasCutCallPermission ? 'Cut call: Permission granted' : 'Cut call: Permission required',
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: _hasCutCallPermission ? AppTheme.successGreen : Colors.orange.shade800,
                  ),
                ),
                const SizedBox(height: 16),
                AppTheme.primaryButton(
                  label: 'Test card',
                  onPressed: () async {
                    await CallOverlayBridge.showFloatingOverlay(
                      clientName: 'Sample Client',
                      clientStage: 'Site Visit',
                      lastSummary: 'Asked for 3BHK in Gomti Nagar. Discussed site visit.',
                      icebreaker: 'Confirm preferred visit time.',
                      phoneNumber: '+91 98765 43210',
                      quotation: '₹85 Lakh',
                      lastCallDate: '26 Dec 2026, 04:15 PM',
                      callCount: '1',
                      category: 'client',
                    );
                  },
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: AppTheme.secondaryButton(
                        label: 'Hide card',
                        onPressed: () async {
                          await CallOverlayBridge.hideFloatingOverlay();
                        },
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: AppTheme.secondaryButton(
                        label: 'Overlay perm',
                        onPressed: () async {
                          await CallOverlayBridge.requestOverlayPermission();
                          await _checkPermission();
                        },
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                AppTheme.secondaryButton(
                  label: _hasCutCallPermission ? 'Cut call ready' : 'Allow cut call',
                  onPressed: () async {
                    await CallOverlayBridge.requestCutCallPermission();
                    await Future.delayed(const Duration(milliseconds: 500));
                    await _checkPermission();
                  },
                ),
                const SizedBox(height: 10),
                AppTheme.secondaryButton(
                  label: 'Open call update',
                  onPressed: () {
                    PostCallReviewDialog.show(
                      context,
                      phoneNumber: '',
                      initialName: '',
                      suggestedSummary: '',
                      suggestedActionable: '',
                    );
                  },
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
