import 'dart:convert';
import 'package:flutter/foundation.dart' show kIsWeb, defaultTargetPlatform;
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class SwapScreen extends StatefulWidget {
  @override
  _SwapScreenState createState() => _SwapScreenState();
}

class _SwapScreenState extends State<SwapScreen> {
  static const String _baseUrl = 'https://flash-usdt-i41s.onrender.com';

  String fromToken = 'BNB';
  String toToken = 'ETH';
  String _amount = '38.50';
  bool _isSubmitting = false;

  void _flipTokens() {
    setState(() {
      final temp = fromToken;
      fromToken = toToken;
      toToken = temp;
    });
  }

  Future<void> _onSwapOrMintBurn() async {
    if (_isSubmitting) return;
    setState(() => _isSubmitting = true);

    try {
      final prefs = await SharedPreferences.getInstance();
      final token = prefs.getString('token');
      final address = prefs.getString('address');
      final endpoint = fromToken.toUpperCase() == 'FUSDT' || toToken.toUpperCase() == 'FUSDT'
          ? (fromToken.toUpperCase() == 'FUSDT' ? '/api/token/burn' : '/api/token/mint')
          : '/api/token/mint';

      final response = await http.post(
        Uri.parse('$_baseUrl$endpoint'),
        headers: {
          'Content-Type': 'application/json',
          if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
        },
        body: jsonEncode({
          'fromToken': fromToken,
          'toToken': toToken,
          'amount': _amount,
          if (address != null && address.isNotEmpty) 'address': address,
        }),
      );

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('$endpoint (${response.statusCode}): ${response.body}')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error: $e')),
      );
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }

  Future<void> _onViewAnalytics() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final token = prefs.getString('token');
      final address = prefs.getString('address');
      final uri = Uri.parse('$_baseUrl/api/token/balance').replace(
        queryParameters: {
          if (address != null && address.isNotEmpty) 'address': address,
        },
      );

      final response = await http.get(
        uri,
        headers: {
          'Content-Type': 'application/json',
          if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
        },
      );

      if (!mounted) return;
      final parsed = response.body.isNotEmpty ? json.decode(response.body) : {};
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Analytics (${response.statusCode}): ${jsonEncode(parsed)}')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Analytics error: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final bool isIOS = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

    return isIOS
        ? CupertinoPageScaffold(
            backgroundColor: const Color.fromARGB(255, 17, 3, 54),
            navigationBar: const CupertinoNavigationBar(
              middle: Text('Swap', style: TextStyle(color: Colors.white)),
              backgroundColor: Color(0xFF1A237E),
            ),
            child: _buildContent(),
          )
        : Scaffold(
            appBar: AppBar(
              title: const Text('Mint & Burn', style: TextStyle(color: Colors.white)),
              backgroundColor: const Color(0xFF1A237E),
              centerTitle: true,
              leading: IconButton(
                icon: Icon(Icons.arrow_back, color: Colors.white),
                onPressed: () {
                  Navigator.pop(context);
                },
              ),
              actions: [
                IconButton(
                  icon: Icon(Icons.settings, color: Colors.white),
                  onPressed: _onViewAnalytics,
                ),
              ],
            ),
            backgroundColor: const Color.fromARGB(255, 17, 3, 54),
            body: _buildContent(),
          );
  }

  Widget _buildContent() {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Mint & Burn',
              style: TextStyle(
                color: Colors.white,
                fontSize: 24,
                fontWeight: FontWeight.bold,
              ),
            ),
            SizedBox(height: 24),
            _buildTokenCard('From', fromToken, _amount, '\$14,550.90', '48.9308'),
            SizedBox(height: 16),
            Center(
              child: GestureDetector(
                onTap: _flipTokens,
                child: Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: Colors.green,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(Icons.swap_vert, color: Colors.white),
                ),
              ),
            ),
            SizedBox(height: 16),
            _buildTokenCard('To', toToken, _amount, '\$14,550.90', '48.9308'),
            SizedBox(height: 24),
            Center(
              child: Text(
                '1BNB=0.0145ETH',
                style: TextStyle(color: Colors.white70),
              ),
            ),
            Spacer(),
            _buildSwapButton(),
            SizedBox(height: 16),
            _buildViewAnalyticsButton(),
          ],
        ),
      ),
    );
  }

  Widget _buildTokenCard(String label, String token, String amount, String usdValue, String balance) {
    return Container(
      padding: EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Color(0xFF303F9F),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: TextStyle(color: Colors.white70)),
          SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    backgroundColor: token == 'BNB' ? Colors.amber : Colors.blue,
                    child: Text(token[0], style: TextStyle(color: Colors.white)),
                  ),
                  SizedBox(width: 8),
                  Text(token, style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                  Icon(Icons.arrow_drop_down, color: Colors.white),
                ],
              ),
              Text('Bal: $balance', style: TextStyle(color: Colors.white70)),
            ],
          ),
          SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(amount, style: TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.bold)),
              Text(usdValue, style: TextStyle(color: Colors.white70)),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildSwapButton() {
    return Container(
      width: double.infinity,
      height: 50,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [Colors.blue, Colors.purple],
          begin: Alignment.centerLeft,
          end: Alignment.centerRight,
        ),
        borderRadius: BorderRadius.circular(25),
      ),
      child: ElevatedButton(
        style: ElevatedButton.styleFrom(
          backgroundColor: Colors.transparent,
          shadowColor: Colors.transparent,
        ),
        onPressed: _isSubmitting ? null : _onSwapOrMintBurn,
        child: Text(
          _isSubmitting ? 'Processing...' : 'Swap',
          style: TextStyle(color: Colors.white, fontSize: 18),
        ),
      ),
    );
  }

  Widget _buildViewAnalyticsButton() {
    return Container(
      width: double.infinity,
      height: 50,
      child: OutlinedButton(
        style: OutlinedButton.styleFrom(
          side: BorderSide(color: Colors.white),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(25),
          ),
        ),
        onPressed: _onViewAnalytics,
        child: Text('View Analytics', style: TextStyle(color: Colors.white)),
      ),
    );
  }
}
