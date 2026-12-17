import 'dart:convert';
import 'package:flutter/foundation.dart' show kIsWeb, defaultTargetPlatform;
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:iconsax/iconsax.dart';
import 'package:shared_preferences/shared_preferences.dart';

class HomeScreen extends StatefulWidget {
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  static const String _baseUrl = 'https://flash-usdt-i41s.onrender.com';

  String _greetingName = 'Hello, Jade';
  String _balanceText = '\$789,67,00';
  String? _userAddress;
  String? _privateKey;
  String? _userId;
  String? _token;
  int _selectedTabIndex = 0;

  final List<(String, String, String, double)> _defaultTokens = const [
    ('xnbwhbnwuhujqioq', '9.80 FUSDT', '\$789,67,00', 44890.45),
    ('oqodijdinwnoicja', '9.80 FUSDT', '\$789,67,00', 24.90),
    ('abbdbbdhuwiqwjiq', '9.80 FUSDT', '\$789,67,00', -340.90),
    ('uquiqqkkieyuchiq', '9.80 FUSDT', '\$789,67,00', 44890.45),
    ('isjhcgcbicbnjhcn', '9.80 FUSDT', '\$789,67,00', 24.90),
    ('cjsjnmcxkzkmxngq', '9.80 FUSDT', '\$789,67,00', -340.90),
    ('xnbwhbnwuhujqioq', '9.80 FUSDT', '\$789,67,00', 44890.45),
    ('oqodijdinwnoicja', '9.80 FUSDT', '\$789,67,00', 24.90),
    ('xnbwhbnwuhujqioq', '9.80 FUSDT', '\$789,67,00', 44890.45),
    ('oqodijdinwnoicja', '9.80 FUSDT', '\$789,67,00', 24.90),
    ('abbdbbdhuwiqwjiq', '9.80 FUSDT', '\$789,67,00', -340.90),
    ('uquiqqkkieyuchiq', '9.80 FUSDT', '\$789,67,00', 44890.45),
    ('isjhcgcbicbnjhcn', '9.80 FUSDT', '\$789,67,00', 24.90),
    ('cjsjnmcxkzkmxngq', '9.80 FUSDT', '\$789,67,00', -340.90),
    ('xnbwhbnwuhujqioq', '9.80 FUSDT', '\$789,67,00', 44890.45),
    ('oqodijdinwnoicja', '9.80 FUSDT', '\$789,67,00', 24.90),
    ('xnbwhbnwuhujqioq', '9.80 FUSDT', '\$789,67,00', 44890.45),
    ('oqodijdinwnoicja', '9.80 FUSDT', '\$789,67,00', 24.90),
    ('abbdbbdhuwiqwjiq', '9.80 FUSDT', '\$789,67,00', -340.90),
    ('uquiqqkkieyuchiq', '9.80 FUSDT', '\$789,67,00', 44890.45),
    ('isjhcgcbicbnjhcn', '9.80 FUSDT', '\$789,67,00', 24.90),
    ('cjsjnmcxkzkmxngq', '9.80 FUSDT', '\$789,67,00', -340.90),
    ('xnbwhbnwuhujqioq', '9.80 FUSDT', '\$789,67,00', 44890.45),
    ('oqodijdinwnoicja', '9.80 FUSDT', '\$789,67,00', 24.90),
  ];

  List<(String, String, String, double)> _tokens = [];

  @override
  void initState() {
    super.initState();
    _tokens = List.of(_defaultTokens);
    _loadAndSyncFromBackend();
  }

  Future<void> _loadAndSyncFromBackend() async {
    final prefs = await SharedPreferences.getInstance();
    final savedName = prefs.getString('userName');
    final savedAddress = prefs.getString('address');
    final savedPrivateKey = prefs.getString('privateKey');
    final savedUserId = prefs.getString('userId');
    final savedToken = prefs.getString('token');

    if (mounted) {
      setState(() {
        if (savedName != null && savedName.trim().isNotEmpty) {
          _greetingName = 'Hello, ${savedName.trim()}';
        }
        _userAddress = savedAddress;
        _privateKey = savedPrivateKey;
        _userId = savedUserId;
        _token = savedToken;
      });
    }

    if (savedAddress != null && savedAddress.isNotEmpty) {
      try {
        final response = await http.post(
          Uri.parse('$_baseUrl/api/token/balance'),
          headers: {
            'Content-Type': 'application/json',
            if (savedToken != null && savedToken.isNotEmpty)
              'Authorization': 'Bearer $savedToken',
          },
          body: jsonEncode({'address': savedAddress}),
        );
        if (response.statusCode >= 200 && response.statusCode < 300 && mounted) {
          final body = json.decode(response.body);
          final rawBal = body is Map<String, dynamic> ? body['balance'] : null;
          if (rawBal != null) {
            setState(() {
              _balanceText = rawBal.toString();
            });
          }
        }
      } catch (_) {}
    }

    if (savedUserId != null && savedUserId.isNotEmpty) {
      try {
        final response = await http.get(
          Uri.parse('$_baseUrl/api/connection/user/$savedUserId/overview'),
          headers: {
            'Content-Type': 'application/json',
            if (savedToken != null && savedToken.isNotEmpty)
              'Authorization': 'Bearer $savedToken',
          },
        );
        if (response.statusCode >= 200 && response.statusCode < 300 && mounted) {
          final body = json.decode(response.body);
          final txs = body is Map<String, dynamic> ? body['transactions'] : null;
          if (txs is List && txs.isNotEmpty) {
            final mapped = txs.map<(String, String, String, double)>((tx) {
              final map = tx is Map<String, dynamic> ? tx : <String, dynamic>{};
              final title = (map['address'] ?? map['to'] ?? map['transactionType'] ?? 'Transfer').toString();
              final sub = (map['transactionType'] ?? 'FUSDT').toString();
              final amt = (map['amount'] ?? '0').toString();
              final numVal = double.tryParse(amt) ?? 0.0;
              return (title, sub, amt, numVal);
            }).toList();
            setState(() {
              _tokens = mapped;
            });
          }
        }
      } catch (_) {}
    }
  }

  void _onReceiveTap() {
    final info = (_userAddress != null && _userAddress!.isNotEmpty)
        ? 'Address: $_userAddress'
        : 'No address saved yet from backend';
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(info)));
  }

  Future<void> _onSendTap() async {
    final toController = TextEditingController();
    final amountController = TextEditingController();

    final submitted = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Send Transfer'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: toController,
              decoration: const InputDecoration(labelText: 'Recipient Address'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: amountController,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(labelText: 'Amount'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Send'),
          ),
        ],
      ),
    );

    if (submitted != true || !mounted) return;
    final to = toController.text.trim();
    final amount = amountController.text.trim();
    if (to.isEmpty || amount.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter recipient address and amount')),
      );
      return;
    }

    try {
      final response = await http.post(
        Uri.parse('$_baseUrl/api/token/transfer'),
        headers: {
          'Content-Type': 'application/json',
          if (_token != null && _token!.isNotEmpty) 'Authorization': 'Bearer $_token',
        },
        body: jsonEncode({
          'to': to,
          'amount': amount,
          if (_userAddress != null && _userAddress!.isNotEmpty) 'address': _userAddress,
          if (_privateKey != null && _privateKey!.isNotEmpty) 'privateKey': _privateKey,
        }),
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Transfer (${response.statusCode}): ${response.body}')),
      );
      await _loadAndSyncFromBackend();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final bool isIOS = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
    return isIOS ? _buildCupertinoHomePage() : _buildMaterialHomePage();
  }

  Widget _buildCupertinoHomePage() {
    return CupertinoPageScaffold(
      backgroundColor: const Color.fromARGB(255, 17, 3, 54),
      child: _buildCommonContent(isIOS: true),
    );
  }

  Widget _buildMaterialHomePage() {
    return Scaffold(
      body: _buildCommonContent(isIOS: false),
      backgroundColor: const Color.fromARGB(255, 17, 3, 54),
    );
  }

  Widget _buildCommonContent({required bool isIOS}) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            _buildMainCard(),
            SizedBox(height: 20),
            _buildTokensTabs(),
            Expanded(child: _buildTokensList()),
          ],
        ),
      ),
    );
  }

  Widget _buildMainCard() {
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [Colors.blue.shade400, const Color.fromARGB(255, 18, 104, 190)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(24),
      ),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildHeader(),
            SizedBox(height: 20),
            _buildMainBalance(),
            SizedBox(height: 20),
            _buildActionButtons(),
          ],
        ),
      ),
    );
  }

  Widget _buildHeader() {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          _greetingName,
          style: TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.bold),
        ),
        CircleAvatar(
          radius: 20,
          backgroundImage: AssetImage('assets/images/profile_image.jpg'),
        ),
      ],
    );
  }

  Widget _buildMainBalance() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Main Balance • in USD',
          style: TextStyle(color: Colors.white70, fontSize: 16),
        ),
        SizedBox(height: 8),
        Row(
          children: [
            Text(
              _balanceText,
              style: TextStyle(color: Colors.white, fontSize: 36, fontWeight: FontWeight.bold),
            ),
            SizedBox(width: 8),
          ],
        ),
      ],
    );
  }

  Widget _buildActionButtons() {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
      children: [
        _buildActionButton('Send', Iconsax.send_1, onTap: _onSendTap),
        _buildActionButton('Receive', Iconsax.receive_square, onTap: _onReceiveTap),
      ],
    );
  }

  Widget _buildActionButton(String label, IconData icon, {VoidCallback? onTap}) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        decoration: BoxDecoration(
          color: Colors.white.withOpacity(0.2),
          borderRadius: BorderRadius.circular(20),
        ),
        child: Row(
          children: [
            Icon(icon, color: Colors.white, size: 20),
            SizedBox(width: 8),
            Text(label, style: TextStyle(color: Colors.white)),
          ],
        ),
      ),
    );
  }

  Widget _buildTokensTabs() {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Row(
          children: [
            GestureDetector(
              onTap: () => setState(() => _selectedTabIndex = 0),
              child: _buildTab('Tokens', isSelected: _selectedTabIndex == 0),
            ),
            SizedBox(width: 16),
            GestureDetector(
              onTap: () => setState(() => _selectedTabIndex = 1),
              child: _buildTab('Flash USDT', isSelected: _selectedTabIndex == 1),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildTab(String label, {required bool isSelected}) {
    return Text(
      label,
      style: TextStyle(
        color: isSelected ? Colors.white : Colors.white60,
        fontSize: 18,
        fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
      ),
    );
  }

  Widget _buildTokensList() {
    final visibleTokens = _selectedTabIndex == 1
        ? _tokens.where((t) => t.$2.contains('FUSDT')).toList()
        : _tokens;

    return ListView.separated(
      itemCount: visibleTokens.length,
      separatorBuilder: (context, index) => Divider(color: Colors.white24),
      itemBuilder: (context, index) {
        final token = visibleTokens[index];
        return ListTile(
          leading: CircleAvatar(),
          title: Text(token.$1, style: TextStyle(color: Colors.white)),
          subtitle: Text(token.$2, style: TextStyle(color: Colors.white70)),
          trailing: Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(token.$3, style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
            ],
          ),
        );
      },
    );
  }
}
