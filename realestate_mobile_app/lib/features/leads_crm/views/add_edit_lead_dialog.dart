import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';
import '../../../core/database/app_database.dart';
import '../../../core/database/models/lead_entity.dart';
import '../../../core/theme/app_theme.dart';
import '../dynamic_schema/field_definition.dart';
import '../dynamic_schema/dynamic_form_widget.dart';

class AddEditLeadDialog extends StatefulWidget {
  final LeadEntity? lead;
  final VoidCallback? onSaved;

  const AddEditLeadDialog({super.key, this.lead, this.onSaved});

  static Future<void> show(BuildContext context, {LeadEntity? lead, VoidCallback? onSaved}) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => AddEditLeadDialog(lead: lead, onSaved: onSaved),
    );
  }

  @override
  State<AddEditLeadDialog> createState() => _AddEditLeadDialogState();
}

class _AddEditLeadDialogState extends State<AddEditLeadDialog> {
  final _formKey = GlobalKey<FormState>();
  late TextEditingController _nameController;
  late TextEditingController _phoneController;
  late TextEditingController _budgetController;
  late TextEditingController _locationController;

  String _selectedStageId = 'new_lead';
  String _selectedInventoryType = '2BHK';
  Map<String, dynamic> _customFieldsData = {};
  List<FieldDefinition> _dynamicFields = [];

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(text: widget.lead?.name ?? '');
    _phoneController = TextEditingController(text: widget.lead?.phoneNumber ?? '');
    _budgetController = TextEditingController(
      text: widget.lead != null && widget.lead!.budgetInr > 0
          ? (widget.lead!.budgetInr / 100000).toStringAsFixed(0)
          : '',
    );
    final rawLoc = widget.lead?.preferredLocation ?? '';
    _locationController = TextEditingController(text: rawLoc == 'Not Specified' ? '' : rawLoc);
    _selectedStageId = widget.lead?.currentStageId ?? 'new_lead';
    _selectedInventoryType = widget.lead?.inventoryType ?? '2BHK';
    _customFieldsData = Map<String, dynamic>.from(widget.lead?.customFieldsData ?? {});

    _dynamicFields = List.from(FieldDefinition.defaultRealEstateFields);

    _customFieldsData.forEach((k, v) {
      if (k == 'remarksHistory' || k == 'lastRecordingPath') return;
      if (!_dynamicFields.any((f) => f.key == k)) {
        _dynamicFields.add(FieldDefinition(
          key: k,
          label: k[0].toUpperCase() + k.substring(1),
          type: FieldType.text,
        ));
      }
    });
  }

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _budgetController.dispose();
    _locationController.dispose();
    super.dispose();
  }

  Future<void> _handleSave() async {
    if (!_formKey.currentState!.validate()) return;

    final now = DateTime.now();
    final budgetLakhs = double.tryParse(_budgetController.text.trim()) ?? 0.0;

    final lead = LeadEntity(
      id: widget.lead?.id ?? const Uuid().v4(),
      name: _nameController.text.trim(),
      phoneNumber: _phoneController.text.trim(),
      currentStageId: _selectedStageId,
      budgetInr: budgetLakhs * 100000,
      preferredLocation: _locationController.text.trim().isNotEmpty
          ? _locationController.text.trim()
          : 'Not Specified',
      inventoryType: _selectedInventoryType,
      customFieldsData: _customFieldsData,
      isClient: true,
      lastContactedAt: widget.lead?.lastContactedAt ?? now,
      createdAt: widget.lead?.createdAt ?? now,
      updatedAt: now,
    );

    await AppDatabase.instance.saveLead(lead);

    if (mounted) {
      Navigator.pop(context);
      widget.onSaved?.call();
    }
  }

  Future<void> _handleDelete() async {
    final existing = widget.lead;
    if (existing == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete client?', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
        content: Text('Delete "${existing.name}" and its call history? This cannot be undone.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.dangerRed, foregroundColor: Colors.white),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await AppDatabase.instance.deleteLead(existing.id);
    if (mounted) {
      Navigator.pop(context);
      widget.onSaved?.call();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Deleted ${existing.name}'),
          backgroundColor: AppTheme.dangerRed,
        ),
      );
    }
  }

  Widget _fieldLabel(String label) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(
        label,
        style: const TextStyle(
          fontSize: 12.5,
          fontWeight: FontWeight.w600,
          color: AppTheme.textSecondary,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final stages = AppDatabase.instance.getAllStages();

    return Container(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(context).size.height * 0.9,
      ),
      padding: EdgeInsets.only(
        top: 22,
        left: 20,
        right: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      decoration: const BoxDecoration(
        color: AppTheme.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    widget.lead == null ? 'Add client' : 'Edit client',
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                      color: AppTheme.textPrimary,
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close, color: AppTheme.textSecondary),
                    visualDensity: VisualDensity.compact,
                  ),
                ],
              ),
              const SizedBox(height: 14),

              _fieldLabel('Client name'),
              TextFormField(
                controller: _nameController,
                decoration: AppTheme.inputDecoration(),
                validator: (v) => v == null || v.trim().isEmpty ? 'Name is required' : null,
              ),
              const SizedBox(height: 12),

              _fieldLabel('Phone number'),
              TextFormField(
                controller: _phoneController,
                keyboardType: TextInputType.phone,
                decoration: AppTheme.inputDecoration(),
                validator: (v) => v == null || v.trim().isEmpty ? 'Phone number is required' : null,
              ),
              const SizedBox(height: 12),

              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _fieldLabel('Stage'),
                        DropdownButtonFormField<String>(
                          value: stages.any((s) => s.id == _selectedStageId)
                              ? _selectedStageId
                              : (stages.isNotEmpty ? stages.first.id : null),
                          decoration: AppTheme.inputDecoration(),
                          items: stages
                              .map((s) => DropdownMenuItem(value: s.id, child: Text(s.stageName, style: const TextStyle(fontSize: 13))))
                              .toList(),
                          onChanged: (val) {
                            if (val != null) setState(() => _selectedStageId = val);
                          },
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _fieldLabel('Need'),
                        Builder(
                          builder: (context) {
                            final propertyTypes = AppDatabase.instance.getPropertyTypes();
                            if (!propertyTypes.contains(_selectedInventoryType) &&
                                _selectedInventoryType.trim().isNotEmpty) {
                              propertyTypes.add(_selectedInventoryType);
                            }
                            final safeValue = propertyTypes.contains(_selectedInventoryType)
                                ? _selectedInventoryType
                                : (propertyTypes.isNotEmpty ? propertyTypes.first : '2BHK');
                            return DropdownButtonFormField<String>(
                              value: safeValue,
                              decoration: AppTheme.inputDecoration(),
                              items: [
                                ...propertyTypes.map(
                                  (t) => DropdownMenuItem(value: t, child: Text(t, overflow: TextOverflow.ellipsis)),
                                ),
                                const DropdownMenuItem(
                                  value: '__ADD_CUSTOM__',
                                  child: Text('+ Custom Type', style: TextStyle(color: AppTheme.indigoBottom, fontWeight: FontWeight.bold)),
                                ),
                              ],
                              onChanged: (val) async {
                                if (val == '__ADD_CUSTOM__') {
                                  final ctrl = TextEditingController();
                                  final created = await showDialog<String>(
                                    context: context,
                                    builder: (ctx) => AlertDialog(
                                      title: const Text('Add Property Type', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                                      content: TextField(
                                        controller: ctrl,
                                        autofocus: true,
                                        decoration: AppTheme.inputDecoration(hintText: 'Property Type'),
                                      ),
                                      actions: [
                                        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
                                        ElevatedButton(
                                          onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
                                          child: const Text('Add'),
                                        ),
                                      ],
                                    ),
                                  );
                                  ctrl.dispose();
                                  if (created != null && created.isNotEmpty) {
                                    final saved = await AppDatabase.instance.addPropertyType(created);
                                    if (mounted) setState(() => _selectedInventoryType = saved);
                                  }
                                } else if (val != null) {
                                  setState(() => _selectedInventoryType = val);
                                }
                              },
                            );
                          },
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),

              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _fieldLabel('Budget (₹ lakh)'),
                        TextFormField(
                          controller: _budgetController,
                          keyboardType: TextInputType.number,
                          decoration: AppTheme.inputDecoration(),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _fieldLabel('Location'),
                        TextFormField(
                          controller: _locationController,
                          decoration: AppTheme.inputDecoration(),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),

              DynamicFormWidget(
                fields: _dynamicFields,
                initialValues: _customFieldsData,
                onValuesChanged: (vals) {
                  _customFieldsData = vals;
                },
                onFieldAdded: (newField) {
                  setState(() {
                    _dynamicFields.add(newField);
                  });
                },
              ),

              const SizedBox(height: 18),

              AppTheme.primaryButton(
                label: 'Save client',
                onPressed: _handleSave,
              ),
              if (widget.lead != null) ...[
                const SizedBox(height: 10),
                SizedBox(
                  width: double.infinity,
                  child: TextButton.icon(
                    onPressed: _handleDelete,
                    icon: const Icon(Icons.delete_outline, color: AppTheme.dangerRed, size: 18),
                    label: const Text(
                      'Delete client',
                      style: TextStyle(color: AppTheme.dangerRed, fontWeight: FontWeight.w700),
                    ),
                    style: TextButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      backgroundColor: AppTheme.dangerRed.withValues(alpha: 0.08),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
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
