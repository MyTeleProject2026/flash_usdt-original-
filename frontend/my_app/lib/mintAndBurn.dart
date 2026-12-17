import 'package:flutter/foundation.dart' show kIsWeb, defaultTargetPlatform;
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';

class SwapScreen extends StatefulWidget {
  @override
  _SwapScreenState createState() => _SwapScreenState();
}

class _SwapScreenState extends State<SwapScreen> {
  String fromToken = 'BNB';
  String toToken = 'ETH';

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
                  onPressed: () {
                    // Handle settings action
                  },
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
            _buildTokenCard('From', fromToken, '38.50', '\$14,550.90', '48.9308'),
            SizedBox(height: 16),
            Center(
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
            SizedBox(height: 16),
            _buildTokenCard('To', toToken, '38.50', '\$14,550.90', '48.9308'),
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
        onPressed: () {
          // Handle swap action
        },
        child: Text('Swap', style: TextStyle(color: Colors.white, fontSize: 18)),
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
        onPressed: () {
          // Handle view analytics action
        },
        child: Text('View Analytics', style: TextStyle(color: Colors.white)),
      ),
    );
  }
}
